import { Router } from "express";
import { z } from "zod";
import { DebtDirection, Prisma, type Debt, type TransactionType } from "@prisma/client";
import { prisma } from "../db.js";
import { requireUser } from "../middleware/requireUser.js";
import { HttpError } from "../lib/httpError.js";
import { touchAccounts } from "./transactions.js";
import { dateSchema, nameSchema, parseBody, positiveMoneySchema } from "../lib/validation.js";

export const debtsRouter = Router();
debtsRouter.use(requireUser);

// Yearly interest as a string so it stays exact: "6.9", "19.99", up to 100
const rateSchema = z
  .string()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Interest rate must be a number, e.g. '6.9'")
  .refine((value) => Number(value) <= 100, "Interest rate can't be more than 100%");

const createSchema = z.strictObject({
  direction: z.enum(DebtDirection),
  name: nameSchema,
  counterparty: z
    .string()
    .trim()
    .max(60, "Who it's with must be 60 characters or fewer")
    .transform((value) => value || null) // "" means not set
    .nullish(),
  startAmount: positiveMoneySchema,
  startDate: dateSchema,
  interestRate: rateSchema.nullish(),
  minPayment: positiveMoneySchema.nullish(),
  dueDay: z
    .number()
    .int()
    .min(1, "Due day must be between 1 and 31")
    .max(31, "Due day must be between 1 and 31")
    .nullish(),
  // Money you lend: the account it left. Left out for an old debt you're
  // only starting to track.
  accountId: z.uuid().nullish(),
});

// Edits: any subset of the create fields (except where the money came from),
// plus archive/restore
const updateSchema = createSchema
  .omit({ accountId: true })
  .partial()
  .extend({ archived: z.boolean().optional() });

// Lent money coming back, into one of your accounts
const moneyBackSchema = z.strictObject({
  amount: positiveMoneySchema,
  date: dateSchema,
  accountId: z.uuid(),
});

// A repayment is money moving the opposite way to how the debt started:
// paying out (EXPENSE) on money you owe; lent money coming back (LEND_BACK,
// or INCOME from before lending had its own kind) on money you lent. The
// other way (the loan landing as income, the money lent out) isn't counted.
const repaymentTypes: Record<DebtDirection, TransactionType[]> = {
  OWED_BY_ME: ["EXPENSE"],
  OWED_TO_ME: ["LEND_BACK", "INCOME"],
};

// How much has been repaid on each of a user's debts
async function getRepaid(userId: string, debtIds?: string[]) {
  const rows = await prisma.transaction.groupBy({
    by: ["debtId", "type"],
    where: { userId, debtId: debtIds ? { in: debtIds } : { not: null } },
    _sum: { amount: true },
  });

  const debts = await prisma.debt.findMany({
    where: { userId, ...(debtIds ? { id: { in: debtIds } } : {}) },
    select: { id: true, direction: true },
  });
  const direction = new Map(debts.map((d) => [d.id, d.direction]));

  const repaid = new Map<string, Prisma.Decimal>();
  for (const row of rows) {
    if (!row.debtId || !repaymentTypes[direction.get(row.debtId)!].includes(row.type)) continue;
    const sum = row._sum.amount ?? new Prisma.Decimal(0);
    repaid.set(row.debtId, (repaid.get(row.debtId) ?? new Prisma.Decimal(0)).plus(sum));
  }
  return repaid;
}

// The account each lent debt's money left from, so paying it back can offer
// the same account
async function getSources(userId: string, debtIds?: string[]) {
  const lent = await prisma.transaction.findMany({
    where: { userId, type: "LEND_OUT", ...(debtIds ? { debtId: { in: debtIds } } : {}) },
    select: { debtId: true, accountId: true },
    orderBy: { createdAt: "asc" },
  });
  const sources = new Map<string, string>();
  for (const t of lent) if (t.debtId && !sources.has(t.debtId)) sources.set(t.debtId, t.accountId);
  return sources;
}

// An account money can move in or out of: one of yours, and not archived
async function findActiveAccount(userId: string, id: string) {
  const account = await prisma.account.findFirst({ where: { id, userId, archivedAt: null } });
  if (!account) throw new HttpError(400, "Choose an active account");
  return account;
}

// Money and dates go out as strings so they stay exact: "15000.00", "2026-01-15"
function toJson(debt: Debt, repaid = new Prisma.Decimal(0), fromAccountId: string | null = null) {
  const left = Prisma.Decimal.max(debt.startAmount.minus(repaid), 0); // overpaid shows as 0
  return {
    id: debt.id,
    direction: debt.direction,
    name: debt.name,
    counterparty: debt.counterparty,
    startAmount: debt.startAmount.toFixed(2),
    startDate: debt.startDate.toISOString().slice(0, 10),
    interestRate: debt.interestRate?.toFixed(2) ?? null,
    minPayment: debt.minPayment?.toFixed(2) ?? null,
    dueDay: debt.dueDay,
    repaid: repaid.toFixed(2),
    left: left.toFixed(2),
    fromAccountId, // lent money: the account it left
    archivedAt: debt.archivedAt,
    updatedAt: debt.updatedAt,
  };
}

// Finds a debt only if it belongs to this user; otherwise 404
async function findOwned(userId: string, id: string) {
  const debt = await prisma.debt.findFirst({ where: { id, userId } });
  if (!debt) throw new HttpError(404, "Debt not found");
  return debt;
}

// GET /api/debts?includeArchived=true
debtsRouter.get("/", async (req, res) => {
  const userId = req.user!.id;
  const [debts, repaid, sources] = await Promise.all([
    prisma.debt.findMany({
      where: {
        userId,
        ...(req.query.includeArchived === "true" ? {} : { archivedAt: null }),
      },
      orderBy: { createdAt: "asc" },
    }),
    getRepaid(userId),
    getSources(userId),
  ]);

  res.json(debts.map((d) => toJson(d, repaid.get(d.id), sources.get(d.id) ?? null)));
});

// add a new debt
debtsRouter.post("/", async (req, res) => {
  const userId = req.user!.id;
  const { accountId, ...data } = parseBody(createSchema, req.body);

  if (!accountId) {
    const debt = await prisma.debt.create({
      data: { ...data, startDate: new Date(data.startDate), userId },
    });
    res.status(201).json(toJson(debt));
    return;
  }

  // Lending from an account: the debt and the money leaving happen together
  if (data.direction !== "OWED_TO_ME") {
    throw new HttpError(400, "Only money you lend can come from an account");
  }
  await findActiveAccount(userId, accountId);
  const startDate = new Date(data.startDate);
  const debt = await prisma.$transaction(async (tx) => {
    const created = await tx.debt.create({ data: { ...data, startDate, userId } });
    await tx.transaction.create({
      data: {
        type: "LEND_OUT",
        amount: data.startAmount,
        date: startDate,
        userId,
        accountId,
        debtId: created.id,
      },
    });
    await tx.account.update({ where: { id: accountId }, data: { updatedAt: new Date() } });
    return created;
  });
  res.status(201).json(toJson(debt, undefined, accountId));
});

// edits a debt, or archives/restores it
debtsRouter.patch("/:id", async (req, res) => {
  const userId = req.user!.id;
  const debt = await findOwned(userId, req.params.id);
  const { archived, startDate, ...changes } = parseBody(updateSchema, req.body);

  // Flipping who owes whom would turn past repayments into the wrong kind
  if (changes.direction !== undefined && changes.direction !== debt.direction) {
    const used = await prisma.transaction.count({ where: { debtId: debt.id } });
    if (used > 0) {
      throw new HttpError(
        409,
        "This debt has transactions, so you can't change who owes whom. Add a new debt instead.",
      );
    }
  }

  // Changing how much was lent, or when, changes the money that left the
  // account too, so the balance stays right
  const lendingChanges = {
    ...(changes.startAmount === undefined ? {} : { amount: changes.startAmount }),
    ...(startDate === undefined ? {} : { date: new Date(startDate) }),
  };
  const [updated] = await prisma.$transaction([
    prisma.debt.update({
      where: { id: debt.id },
      data: {
        ...changes,
        ...(startDate === undefined ? {} : { startDate: new Date(startDate) }),
        ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }),
      },
    }),
    ...(Object.keys(lendingChanges).length > 0
      ? [
          prisma.transaction.updateMany({
            where: { debtId: debt.id, type: "LEND_OUT" },
            data: lendingChanges,
          }),
        ]
      : []),
  ]);
  const [repaid, sources] = await Promise.all([
    getRepaid(userId, [updated.id]),
    getSources(userId, [updated.id]),
  ]);
  res.json(toJson(updated, repaid.get(updated.id), sources.get(updated.id) ?? null));
});

// POST /api/debts/:id/money-back  { amount, date, accountId }
// Lent money coming back into one of your accounts. Not income: it was
// already yours.
debtsRouter.post("/:id/money-back", async (req, res) => {
  const userId = req.user!.id;
  const debt = await findOwned(userId, req.params.id);
  const { amount, date, accountId } = parseBody(moneyBackSchema, req.body);

  if (debt.direction !== "OWED_TO_ME") {
    throw new HttpError(400, "Only money you lent can be paid back to you");
  }
  if (debt.archivedAt) throw new HttpError(400, "Restore this debt first");
  await findActiveAccount(userId, accountId);

  await prisma.$transaction([
    prisma.transaction.create({
      data: { type: "LEND_BACK", amount, date: new Date(date), userId, accountId, debtId: debt.id },
    }),
    touchAccounts(userId, [accountId]),
  ]);

  const [repaid, sources] = await Promise.all([
    getRepaid(userId, [debt.id]),
    getSources(userId, [debt.id]),
  ]);
  const fresh = await findOwned(userId, debt.id);
  res.status(201).json(toJson(fresh, repaid.get(debt.id), sources.get(debt.id) ?? null));
});

// Permanently deletes a debt, but only if no income or expenses use it.
// Its own lending (money lent out and back) goes with it, which puts the
// accounts back as they were.
debtsRouter.delete("/:id", async (req, res) => {
  const userId = req.user!.id;
  const debt = await findOwned(userId, req.params.id);

  const used = await prisma.transaction.count({
    where: { debtId: debt.id, type: { notIn: ["LEND_OUT", "LEND_BACK"] } },
  });
  if (used > 0) {
    throw new HttpError(
      409,
      `"${debt.name}" has transactions, so it can't be deleted. You can archive it instead.`,
    );
  }

  const lending = await prisma.transaction.findMany({
    where: { debtId: debt.id },
    select: { accountId: true },
  });
  await prisma.$transaction([
    prisma.transaction.deleteMany({ where: { debtId: debt.id } }),
    prisma.debt.delete({ where: { id: debt.id } }),
    touchAccounts(userId, [...new Set(lending.map((t) => t.accountId))]),
  ]);
  res.status(204).end();
});

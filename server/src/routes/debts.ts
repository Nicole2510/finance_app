import { Router } from "express";
import { z } from "zod";
import { DebtDirection, Prisma, type Debt } from "@prisma/client";
import { prisma } from "../db.js";
import { requireUser } from "../middleware/requireUser.js";
import { HttpError } from "../lib/httpError.js";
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
});

// Edits: any subset of the create fields, plus archive/restore
const updateSchema = createSchema.partial().extend({ archived: z.boolean().optional() });

// A repayment is money moving the opposite way to how the debt started:
// paying out (EXPENSE) on money you owe, getting money in (INCOME) on money
// you lent. The other way (e.g. the loan landing as income) isn't counted.
const repaymentType = { OWED_BY_ME: "EXPENSE", OWED_TO_ME: "INCOME" } as const;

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
    if (!row.debtId || row.type !== repaymentType[direction.get(row.debtId)!]) continue;
    repaid.set(row.debtId, row._sum.amount ?? new Prisma.Decimal(0));
  }
  return repaid;
}

// Money and dates go out as strings so they stay exact: "15000.00", "2026-01-15"
function toJson(debt: Debt, repaid = new Prisma.Decimal(0)) {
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
  const [debts, repaid] = await Promise.all([
    prisma.debt.findMany({
      where: {
        userId,
        ...(req.query.includeArchived === "true" ? {} : { archivedAt: null }),
      },
      orderBy: { createdAt: "asc" },
    }),
    getRepaid(userId),
  ]);

  res.json(debts.map((d) => toJson(d, repaid.get(d.id))));
});

// add a new debt
debtsRouter.post("/", async (req, res) => {
  const data = parseBody(createSchema, req.body);

  const debt = await prisma.debt.create({
    data: { ...data, startDate: new Date(data.startDate), userId: req.user!.id },
  });
  res.status(201).json(toJson(debt));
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

  const updated = await prisma.debt.update({
    where: { id: debt.id },
    data: {
      ...changes,
      ...(startDate === undefined ? {} : { startDate: new Date(startDate) }),
      ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }),
    },
  });
  const repaid = await getRepaid(userId, [updated.id]);
  res.json(toJson(updated, repaid.get(updated.id)));
});

// Permanently deletes a debt, but only if no transactions use it
debtsRouter.delete("/:id", async (req, res) => {
  const debt = await findOwned(req.user!.id, req.params.id);

  const used = await prisma.transaction.count({ where: { debtId: debt.id } });
  if (used > 0) {
    throw new HttpError(
      409,
      `"${debt.name}" has transactions, so it can't be deleted. You can archive it instead.`,
    );
  }

  await prisma.debt.delete({ where: { id: debt.id } });
  res.status(204).end();
});

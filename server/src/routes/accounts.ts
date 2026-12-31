import { Router } from "express";
import { z } from "zod";
import { AccountType, Prisma, type Account } from "@prisma/client";
import { prisma } from "../db.js";
import { requireUser } from "../middleware/requireUser.js";
import { getBalances } from "../lib/balances.js";
import { adjustmentAmount } from "../lib/reconcile.js";
import { HttpError } from "../lib/httpError.js";
import {
  dateSchema,
  moneySchema,
  nameSchema,
  parseBody,
  positiveMoneySchema,
} from "../lib/validation.js";

export const accountsRouter = Router();
accountsRouter.use(requireUser);

const createSchema = z.strictObject({
  name: nameSchema,
  type: z.enum(AccountType),
  openingBalance: moneySchema,
  openingDate: dateSchema,
  creditLimit: positiveMoneySchema.nullish(), // credit cards only
});

// Only credit cards have a limit
function checkCreditLimit(type: AccountType, creditLimit: string | null | undefined) {
  if (creditLimit != null && type !== "CREDIT_CARD") {
    throw new HttpError(400, "Only credit cards can have a credit limit");
  }
}

// Edits: any subset of the create fields, plus archive/restore
const updateSchema = createSchema.partial().extend({ archived: z.boolean().optional() });

// Money and dates go out as strings so they stay exact: "2430.00", "2026-10-01"
function toJson(account: Account, balance: Prisma.Decimal | undefined) {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    openingBalance: account.openingBalance.toFixed(2),
    openingDate: account.openingDate.toISOString().slice(0, 10),
    currentBalance: (balance ?? account.openingBalance).toFixed(2),
    creditLimit: account.creditLimit?.toFixed(2) ?? null,
    archivedAt: account.archivedAt,
    updatedAt: account.updatedAt,
  };
}

// Finds an account only if it belongs to this user; otherwise 404
async function findOwned(userId: string, id: string) {
  const account = await prisma.account.findFirst({ where: { id, userId } });
  if (!account) throw new HttpError(404, "Account not found");
  return account;
}

// GET /api/accounts?includeArchived=true
accountsRouter.get("/", async (req, res) => {
  const userId = req.user!.id;
  const [accounts, balances] = await Promise.all([
    prisma.account.findMany({
      where: {
        userId,
        ...(req.query.includeArchived === "true" ? {} : { archivedAt: null }),
      },
      orderBy: { createdAt: "asc" },
    }),
    getBalances(userId),
  ]);

  res.json(accounts.map((a) => toJson(a, balances.get(a.id))));
});

accountsRouter.post("/", async (req, res) => {
  const data = parseBody(createSchema, req.body);
  checkCreditLimit(data.type, data.creditLimit);

  const account = await prisma.account.create({
    data: { ...data, openingDate: new Date(data.openingDate), userId: req.user!.id },
  });
  res.status(201).json(toJson(account, undefined));
});

accountsRouter.patch("/:id", async (req, res) => {
  const userId = req.user!.id;
  const account = await findOwned(userId, req.params.id);
  const { archived, openingDate, ...changes } = parseBody(updateSchema, req.body);

  // Checked against the type the account will have after this edit. A card
  // changed to another type loses its limit.
  const type = changes.type ?? account.type;
  checkCreditLimit(type, changes.creditLimit);
  if (type !== "CREDIT_CARD") changes.creditLimit = null;

  // Moving the opening date later would silently stop transactions between
  // the old and new dates counting toward the balance, so block that. (Ones
  // already before the old date are history and don't count either way.)
  if (openingDate !== undefined) {
    const earlier = await prisma.transaction.count({
      where: {
        OR: [{ accountId: account.id }, { toAccountId: account.id }],
        date: { gte: account.openingDate, lt: new Date(openingDate) },
      },
    });
    if (earlier > 0) {
      throw new HttpError(
        409,
        "This account has transactions before that date. Choose an earlier opening date.",
      );
    }
  }

  const updated = await prisma.account.update({
    where: { id: account.id },
    data: {
      ...changes,
      ...(openingDate === undefined ? {} : { openingDate: new Date(openingDate) }),
      ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }),
    },
  });
  const balances = await getBalances(userId);
  res.json(toJson(updated, balances.get(updated.id)));
});

const reconcileSchema = z.strictObject({
  actualBalance: moneySchema, // what the bank says, e.g. "950.26" (negative if owed)
  date: dateSchema, // the day the bank showed it (the user's today)
});

// POST /api/accounts/:id/reconcile
// Records an adjustment for the difference between the app's balance and the
// real one, so history stays intact instead of the balance being overwritten
accountsRouter.post("/:id/reconcile", async (req, res) => {
  const userId = req.user!.id;
  const account = await findOwned(userId, req.params.id);
  const { actualBalance, date } = parseBody(reconcileSchema, req.body);

  if (account.archivedAt) {
    throw new HttpError(400, "Restore this account before reconciling it");
  }
  if (new Date(date) < account.openingDate) {
    throw new HttpError(400, "The date can't be before the account's opening date");
  }

  const current = (await getBalances(userId)).get(account.id) ?? account.openingBalance;
  const amount = adjustmentAmount(current, actualBalance);
  if (amount.isZero()) throw new HttpError(400, "Your balance already matches");

  // The adjustment and the account's "updated" time change together
  await prisma.$transaction([
    prisma.transaction.create({
      data: { type: "ADJUSTMENT", amount, date: new Date(date), userId, accountId: account.id },
    }),
    prisma.account.update({ where: { id: account.id }, data: { updatedAt: new Date() } }),
  ]);

  const updated = await findOwned(userId, account.id);
  const balances = await getBalances(userId);
  res.status(201).json({
    adjustment: amount.toFixed(2),
    account: toJson(updated, balances.get(updated.id)),
  });
});

// Permanently deletes an account, but only if no transactions use it
accountsRouter.delete("/:id", async (req, res) => {
  const account = await findOwned(req.user!.id, req.params.id);

  const used = await prisma.transaction.count({
    where: { OR: [{ accountId: account.id }, { toAccountId: account.id }] },
  });
  if (used > 0) {
    throw new HttpError(
      409,
      `"${account.name}" has transactions, so it can't be deleted. You can archive it instead.`,
    );
  }

  await prisma.account.delete({ where: { id: account.id } });
  res.status(204).end();
});

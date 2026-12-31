import { Router } from "express";
import { z } from "zod";
import {
  Prisma,
  type Account,
  type Category,
  type IncomeSource,
  type Transaction,
} from "@prisma/client";
import { prisma } from "../db.js";
import { requireUser } from "../middleware/requireUser.js";
import { HttpError } from "../lib/httpError.js";
import { dateSchema, moneySchema, parseBody } from "../lib/validation.js";
import { monthRange, monthSchema } from "../lib/months.js";

// Income, expenses and transfers between your own accounts
export const transactionsRouter = Router();
transactionsRouter.use(requireUser);

// Validate transaction details before saving, ensuring positive amounts and optional notes.
export const createSchema = z.strictObject({
  type: z.enum(["INCOME", "EXPENSE"]),
  amount: moneySchema.refine((value) => Number(value) > 0, "amount must be above zero"),
  date: dateSchema,
  accountId: z.uuid(),
  categoryId: z.uuid(),
  incomeSourceId: z.uuid().nullish(),
  debtId: z.uuid().nullish(), // the debt this repays (or, for a new loan, the money arriving)
  notes: z.string().trim().max(200, "notes must be at most 200 characters").nullish(),
});

// Edits: any of the same fields; incomeSourceId or debtId: null removes it
const updateSchema = createSchema.partial();

// Moving money between two of your accounts: from accountId to toAccountId.
// Not income or spending, so no category, income source or debt.
const transferSchema = z.strictObject({
  type: z.literal("TRANSFER"),
  amount: createSchema.shape.amount,
  date: dateSchema,
  accountId: z.uuid(), // where the money leaves
  toAccountId: z.uuid(), // where it arrives
  notes: createSchema.shape.notes,
});

// Editing a transfer: any of the same fields. It stays a transfer.
const updateTransferSchema = transferSchema.partial();

const listSchema = z
  .object({
    limit: z.coerce
      .number()
      .int("Limit must be a whole number")
      .min(1, "Limit must be at least 1")
      .max(50, "Limit cannot exceed 50")
      .optional(),
    month: monthSchema.optional(),
    accountId: z.uuid().optional(),
    categoryId: z.uuid().optional(),
    debtId: z.uuid().optional(),
    // A date range (both days included), across months. Used instead of month.
    from: dateSchema.optional(),
    to: dateSchema.optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, "The start date must be before the end date");

// Related records each transaction is sent with, so the UI can show their names
const related = {
  account: { select: { id: true, name: true } },
  toAccount: { select: { id: true, name: true, type: true } },
  category: { select: { id: true, name: true, emoji: true, group: true } },
  incomeSource: { select: { id: true, name: true } },
  debt: { select: { id: true, name: true, direction: true } },
} satisfies Prisma.TransactionInclude;

type TransactionWithRelated = Prisma.TransactionGetPayload<{ include: typeof related }>;

// Money and dates go out as strings so they stay exact
function toJson(t: TransactionWithRelated) {
  return {
    id: t.id,
    type: t.type,
    amount: t.amount.toFixed(2),
    date: t.date.toISOString().slice(0, 10),
    notes: t.notes,
    account: t.account,
    toAccount: t.toAccount,
    category: t.category,
    incomeSource: t.incomeSource,
    debt: t.debt,
  };
}

export type References = Pick<
  z.infer<typeof createSchema>,
  "type" | "date" | "accountId" | "categoryId" | "incomeSourceId"
>;

type Kept = Pick<Transaction, "accountId" | "categoryId" | "incomeSourceId">;

type Found = {
  account: Account | null;
  category: Category | null;
  source: IncomeSource | null;
};

// The rules a transaction's account, category and income source must follow.
// Returns what's wrong, or null if it's fine. Kept apart from loading so the
// importer can check thousands of rows against records it loaded once.
// When editing, `kept` is the transaction as it was: records it already used
// may have been archived since, and that's fine, so old transactions stay editable.
export function checkReferences(data: References, found: Found, kept?: Kept): string | null {
  const usable = <T extends { id: string; archivedAt: Date | null }>(
    record: T | null,
    keptId: string | null | undefined,
  ) => (record && (record.archivedAt === null || record.id === keptId) ? record : null);

  const account = usable(found.account, kept?.accountId);
  const category = usable(found.category, kept?.categoryId);
  const source = usable(found.source, kept?.incomeSourceId);

  if (!account) return "Choose an active account";
  if (!category) return "Choose an active category";

  if ((data.type === "INCOME") !== (category.group === "INCOME")) {
    return "That category doesn't match this type of transaction";
  }

  if (data.incomeSourceId) {
    if (data.type !== "INCOME") return "Only income can have an income source";
    if (!source) return "Choose an active income source";
  }

  // Dates before the account's opening date are allowed: they're kept as
  // history (in that month's lists and totals) but don't change the balance,
  // which already includes them through the opening balance
  return null;
}

// Loads what a transaction points to (only this user's records, so someone
// else's gets the same message as a missing one), then checks the rules
async function assertValidReferences(userId: string, data: References, kept?: Kept) {
  const [account, category, source] = await Promise.all([
    prisma.account.findFirst({ where: { id: data.accountId, userId } }),
    prisma.category.findFirst({ where: { id: data.categoryId, userId } }),
    data.incomeSourceId
      ? prisma.incomeSource.findFirst({ where: { id: data.incomeSourceId, userId } })
      : null,
  ]);

  const problem = checkReferences(data, { account, category, source }, kept);
  if (problem) throw new HttpError(400, problem);
}

// A transaction can only be linked to one of this user's debts, and not an
// archived one (unless it was already linked to it, so old ones stay editable)
async function assertValidDebt(userId: string, debtId: string, keptDebtId?: string | null) {
  const debt = await prisma.debt.findFirst({ where: { id: debtId, userId } });
  if (!debt || (debt.archivedAt && debt.id !== keptDebtId)) {
    throw new HttpError(400, "Choose an active debt");
  }
}

// A transfer needs two different accounts of this user's, both active (an
// archived one is fine if the transfer already used it, so it stays editable)
async function assertValidTransfer(
  userId: string,
  fromId: string,
  toId: string,
  kept?: Pick<Transaction, "accountId" | "toAccountId">,
) {
  if (fromId === toId) throw new HttpError(400, "Choose two different accounts");
  const accounts = await prisma.account.findMany({
    where: { id: { in: [fromId, toId] }, userId },
  });
  const keptIds = [kept?.accountId, kept?.toAccountId];
  const usable = (id: string) => {
    const account = accounts.find((a) => a.id === id);
    return account && (account.archivedAt === null || keptIds.includes(account.id));
  };
  if (!usable(fromId)) throw new HttpError(400, "Choose an active account to move money from");
  if (!usable(toId)) throw new HttpError(400, "Choose an active account to move money to");
}

// The accounts a transaction changes: both sides of a transfer
function accountsOf(t: Pick<Transaction, "accountId" | "toAccountId">) {
  return t.toAccountId ? [t.accountId, t.toAccountId] : [t.accountId];
}

// Marks accounts as updated now. Called alongside every change to their
// transactions, so an account's "updated" time reflects its latest activity.
export function touchAccounts(userId: string, accountIds: string[]) {
  return prisma.account.updateMany({
    where: { id: { in: accountIds }, userId },
    data: { updatedAt: new Date() },
  });
}

// GET /api/transactions?month=2026-10&accountId=...&categoryId=...
transactionsRouter.get("/", async (req, res) => {
  const { month, accountId, categoryId, debtId, limit, from, to } = parseBody(
    listSchema,
    req.query,
  );
  // "YYYY-MM-DD" strings compare like dates, and the column holds days only
  const range =
    from || to
      ? { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) }
      : month
        ? monthRange(month)
        : undefined;

  const transactions = await prisma.transaction.findMany({
    where: {
      userId: req.user!.id,
      ...(range ? { date: range } : {}),
      // An account's transactions include transfers into it
      ...(accountId ? { OR: [{ accountId }, { toAccountId: accountId }] } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(debtId ? { debtId } : {}),
    },
    include: related,
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: limit, // undefined means no limit
  });

  res.json(transactions.map(toJson));
});

transactionsRouter.post("/", async (req, res) => {
  const userId = req.user!.id;

  if (req.body?.type === "TRANSFER") {
    const data = parseBody(transferSchema, req.body);
    await assertValidTransfer(userId, data.accountId, data.toAccountId);
    const [transaction] = await prisma.$transaction([
      prisma.transaction.create({
        data: { ...data, date: new Date(data.date), userId },
        include: related,
      }),
      touchAccounts(userId, accountsOf(data)),
    ]);
    res.status(201).json(toJson(transaction));
    return;
  }

  const data = parseBody(createSchema, req.body);
  await assertValidReferences(userId, data);
  if (data.debtId) await assertValidDebt(userId, data.debtId);

  // Both happen or neither does
  const [transaction] = await prisma.$transaction([
    prisma.transaction.create({
      data: { ...data, date: new Date(data.date), userId },
      include: related,
    }),
    touchAccounts(userId, [data.accountId]),
  ]);
  res.status(201).json(toJson(transaction));
});

const bulkDeleteSchema = z.strictObject({
  ids: z
    .array(z.uuid())
    .min(1, "Choose at least one transaction")
    .max(500, "Delete at most 500 transactions at a time"),
});

// POST /api/transactions/bulk-delete  { ids: [...] }
// Deletes several transactions together, or none: if any id isn't one of this
// user's transactions, nothing is deleted (and it's a 404, like a single delete)
transactionsRouter.post("/bulk-delete", async (req, res) => {
  const userId = req.user!.id;
  const ids = [...new Set(parseBody(bulkDeleteSchema, req.body).ids)];

  const owned = await prisma.transaction.findMany({
    where: { id: { in: ids }, userId },
    select: { accountId: true, toAccountId: true },
  });
  if (owned.length !== ids.length)
    throw new HttpError(404, "Some of those transactions weren't found");

  const [deleted] = await prisma.$transaction([
    prisma.transaction.deleteMany({ where: { id: { in: ids }, userId } }),
    touchAccounts(userId, [...new Set(owned.flatMap(accountsOf))]),
  ]);
  res.json({ deleted: deleted.count });
});

// Finds a transaction only if it belongs to this user; otherwise 404
async function findOwned(userId: string, id: string) {
  const transaction = await prisma.transaction.findFirst({ where: { id, userId } });
  if (!transaction) throw new HttpError(404, "Transaction not found");
  return transaction;
}

transactionsRouter.patch("/:id", async (req, res) => {
  const userId = req.user!.id;
  const existing = await findOwned(userId, req.params.id);
  if (existing.type === "ADJUSTMENT") {
    throw new HttpError(400, "Adjustments can't be edited. Delete it and reconcile again.");
  }

  if (existing.type === "TRANSFER") {
    const changes = parseBody(updateTransferSchema, req.body);
    // Checked as it would be after the change, e.g. swapping From and To
    const from = changes.accountId ?? existing.accountId;
    const to = changes.toAccountId ?? existing.toAccountId!;
    await assertValidTransfer(userId, from, to, existing);
    const [transaction] = await prisma.$transaction([
      prisma.transaction.update({
        where: { id: existing.id },
        data: { ...changes, ...(changes.date ? { date: new Date(changes.date) } : {}) },
        include: related,
      }),
      touchAccounts(userId, [...new Set([...accountsOf(existing), from, to])]),
    ]);
    res.json(toJson(transaction));
    return;
  }

  const changes = parseBody(updateSchema, req.body);
  if (existing.type === "LEND_OUT" || existing.type === "LEND_BACK") {
    throw new HttpError(400, "Lending is changed from the Debts page");
  }

  // Check the transaction as it would be after the change, not just the new
  // fields: e.g. switching to income also needs an income category
  await assertValidReferences(
    userId,
    {
      type: changes.type ?? existing.type,
      date: changes.date ?? existing.date.toISOString().slice(0, 10),
      accountId: changes.accountId ?? existing.accountId,
      // Income and expenses always have a category (the database enforces it)
      categoryId: changes.categoryId ?? existing.categoryId!,
      incomeSourceId:
        changes.incomeSourceId === undefined ? existing.incomeSourceId : changes.incomeSourceId,
    },
    existing,
  );
  if (changes.debtId) await assertValidDebt(userId, changes.debtId, existing.debtId);

  // Moving it to another account counts as activity on both
  const [transaction] = await prisma.$transaction([
    prisma.transaction.update({
      where: { id: existing.id },
      data: { ...changes, ...(changes.date ? { date: new Date(changes.date) } : {}) },
      include: related,
    }),
    touchAccounts(userId, [existing.accountId, changes.accountId ?? existing.accountId]),
  ]);
  res.json(toJson(transaction));
});

// Delete a transaction
transactionsRouter.delete("/:id", async (req, res) => {
  // Find the transaction, or 404 if it doesn't belong to this user
  const transaction = await findOwned(req.user!.id, req.params.id);

  // Delete the transaction from the database
  await prisma.$transaction([
    prisma.transaction.delete({ where: { id: transaction.id } }),
    touchAccounts(req.user!.id, accountsOf(transaction)),
  ]);

  // Respond with 204 No Content to indicate successful deletion
  res.status(204).end();
});

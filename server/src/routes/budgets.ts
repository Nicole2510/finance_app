import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import { requireUser } from "../middleware/requireUser.js";
import { HttpError } from "../lib/httpError.js";
import { moneySchema, parseBody } from "../lib/validation.js";
import { lastMonths, monthRange, monthSchema, monthStart, previousMonth } from "../lib/months.js";
import { paydaysIn } from "../lib/paydays.js";
import { sumMoney } from "../lib/money.js";

// Monthly budgets: a planned amount per spending category per month
export const budgetsRouter = Router();
budgetsRouter.use(requireUser);

const amountSchema = z.strictObject({
  amount: moneySchema.refine((value) => Number(value) > 0, "amount must be above zero"),
});

const historyMonthsSchema = z.coerce
  .number("months must be a number")
  .int("months must be a whole number") // only accepts whole numbers
  .min(1, "months must be at least 1") // at least 1 month
  .max(24, "months can't be more than 24");

// A month in the URL, e.g. /api/budgets/2026-10
function monthParam(value: unknown) {
  return parseBody(monthSchema, value);
}

// One of the user's categories that can have a budget: spending, not archived.
// Another user's category is "not found", so nobody can tell it exists.
async function budgetableCategory(userId: string, categoryId: unknown) {
  const id = z.uuid().safeParse(categoryId);
  const category = id.success
    ? await prisma.category.findFirst({ where: { id: id.data, userId } })
    : null;
  if (!category) throw new HttpError(404, "Category not found");
  if (category.group === "INCOME") {
    throw new HttpError(400, "Budgets are for spending categories, not income");
  }
  if (category.archivedAt) {
    throw new HttpError(409, "Restore this category to give it a budget");
  }
  return category;
}

// The month's income, as two separate figures that never change each other:
// expected (the paydays in the user's pay schedules) and received (income
// transactions actually recorded)
async function incomeFor(userId: string, month: string) {
  const [schedules, received] = await Promise.all([
    prisma.paySchedule.findMany({
      where: { userId },
      include: { incomeSource: { select: { name: true } } },
    }),
    prisma.transaction.aggregate({
      where: { userId, type: "INCOME", date: monthRange(month) },
      _sum: { amount: true },
    }),
  ]);

  // Each source's schedules decide its paydays together (a later one takes over)
  const bySource = Map.groupBy(schedules, (s) => s.incomeSourceId);
  const paydays = [...bySource.values()]
    .flatMap((group) =>
      paydaysIn(
        group.map((s) => ({ ...s, amount: s.amount.toFixed(2) })),
        month,
      ).map((p) => ({ ...p, source: group[0].incomeSource.name })),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.source.localeCompare(b.source));

  return {
    expected: sumMoney(paydays.map((p) => p.amount)),
    received: received._sum.amount?.toFixed(2) ?? "0.00",
    paydays,
  };
}

// Money moved into savings and investment accounts in a month. Not spending,
// but it counts toward the savings part of the 50/30/20 plan.
async function savedFor(userId: string, month: string) {
  const total = (type: "SAVINGS" | "INVESTMENT") =>
    prisma.transaction
      .aggregate({
        where: { userId, type: "TRANSFER", date: monthRange(month), toAccount: { type } },
        _sum: { amount: true },
      })
      .then((r) => r._sum.amount?.toFixed(2) ?? "0.00");
  const [savings, investments] = await Promise.all([total("SAVINGS"), total("INVESTMENT")]);
  return { savings, investments };
}

// Every spending category for a month, with its budget (or null) and what was
// spent. Archived categories only appear if they have a budget or spending.
// Also the month's expected and received income, and what was moved into
// savings and investment accounts.
budgetsRouter.get("/:month", async (req, res) => {
  const month = monthParam(req.params.month);
  const userId = req.user!.id;

  const [categories, budgets, spending, income, saved] = await Promise.all([
    prisma.category.findMany({
      where: { userId, group: { not: "INCOME" } },
      orderBy: { name: "asc" },
    }),
    prisma.budget.findMany({ where: { userId, month: monthStart(month) } }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { userId, type: "EXPENSE", date: monthRange(month) },
      _sum: { amount: true },
    }),
    incomeFor(userId, month),
    savedFor(userId, month),
  ]);

  const budgetOf = new Map(budgets.map((b) => [b.categoryId, b.amount]));
  const spentOf = new Map(spending.map((s) => [s.categoryId, s._sum.amount]));

  res.json({
    month,
    categories: categories
      .map((c) => ({
        id: c.id,
        name: c.name,
        emoji: c.emoji,
        group: c.group,
        archived: c.archivedAt !== null,
        budget: budgetOf.get(c.id)?.toFixed(2) ?? null,
        spent: spentOf.get(c.id)?.toFixed(2) ?? "0.00",
      }))
      .filter((c) => !c.archived || c.budget !== null || c.spent !== "0.00"),
    income,
    saved,
  });
});

// Which share of 50/30/20 a category's spending counts towards
const BUCKET: Record<string, "needs" | "wants" | "savings"> = {
  NEEDS: "needs",
  WANTS: "wants",
  SAVINGS: "savings",
  DEBT: "savings",
  INVESTMENTS: "savings",
};

// Spending for each month up to and including this one (6 by default, or
// ?months= from 1 to 24), for the charts: the total, split into needs, wants
// and savings & debt, plus debt repayments on their own.
// Only expenses count (not income or adjustments).
budgetsRouter.get("/:month/history", async (req, res) => {
  const month = monthParam(req.params.month); // which month we are querying history for
  const monthsCount = parseBody(
    historyMonthsSchema,
    req.query.months ?? 6, // default to 6 months if not specified
  );
  const userId = req.user!.id;

  const [categories, perMonth] = await Promise.all([
    prisma.category.findMany({
      where: { userId },
      select: { id: true, name: true, emoji: true, group: true },
    }),
    Promise.all(
      lastMonths(month, monthsCount).map(async (m) => ({
        month: m,
        rows: await prisma.transaction.groupBy({
          by: ["categoryId"],
          where: { userId, type: "EXPENSE", date: monthRange(m) },
          _sum: { amount: true },
        }),
      })),
    ),
  ]);
  // looks up a category's group by its id, so we can split spending into needs/wants/savings
  const groupOf = new Map(categories.map((c) => [c.id, c.group]));

  const months = perMonth.map(({ month: m, rows }) => {
    const amounts = {
      needs: [] as string[],
      wants: [] as string[],
      savings: [] as string[],
      debt: [] as string[],
    };
    for (const row of rows) {
      const group = groupOf.get(row.categoryId!) ?? ""; // e.g. "DEBT"
      const bucket = BUCKET[group]; // e.g. "savings"
      if (bucket) amounts[bucket].push(row._sum.amount!.toFixed(2));
      if (group === "DEBT") amounts.debt.push(row._sum.amount!.toFixed(2));
    }
    return {
      month: m,
      spent: sumMoney(rows.map((r) => r._sum.amount!.toFixed(2))),
      needs: sumMoney(amounts.needs),
      wants: sumMoney(amounts.wants),
      savings: sumMoney(amounts.savings),
      debt: sumMoney(amounts.debt),
    };
  });

  // Each category's spending as a line: one amount per month, in the same
  // order as `months` ("0.00" for a month with nothing spent in it)
  const lines = categories.map((c) => ({
    id: c.id,
    name: c.name,
    emoji: c.emoji,
    group: c.group,
    spent: perMonth.map(({ rows }) => {
      const row = rows.find((r) => r.categoryId === c.id);
      return row ? row._sum.amount!.toFixed(2) : "0.00";
    }),
  }));

  // Only categories that had spending, biggest total first
  const total = (line: { spent: string[] }) => Number(sumMoney(line.spent));
  const withSpending = lines.filter((line) => total(line) > 0).sort((a, b) => total(b) - total(a));

  res.json({ months, categories: withSpending });
});

// ---------- Budget plan: the 50/30/20 split of expected income ----------
// Registered before the /:month/:categoryId routes, so "plan" isn't taken as
// a category id.

const percent = z
  .number()
  .int("percentages must be whole numbers")
  .min(0, "percentages can't be below 0")
  .max(100, "percentages can't be above 100");

const planSchema = z
  .strictObject({
    needsPct: percent,
    wantsPct: percent,
    savingsPct: percent,
  })
  .refine(
    (p) => p.needsPct + p.wantsPct + p.savingsPct === 100,
    "Needs, wants and savings must add up to 100%",
  );

function planJson(plan: { month: Date; needsPct: number; wantsPct: number; savingsPct: number }) {
  return {
    from: plan.month.toISOString().slice(0, 7), // the month it started
    needsPct: plan.needsPct,
    wantsPct: plan.wantsPct,
    savingsPct: plan.savingsPct,
  };
}

// The plan a month uses: the latest one starting that month or earlier
budgetsRouter.get("/:month/plan", async (req, res) => {
  const month = monthParam(req.params.month);
  const plan = await prisma.budgetPlan.findFirst({
    where: { userId: req.user!.id, month: { lte: monthStart(month) } },
    orderBy: { month: "desc" },
  });
  res.json({ plan: plan ? planJson(plan) : null });
});

// Saves the plan from this month on. Earlier months keep their own plan.
budgetsRouter.put("/:month/plan", async (req, res) => {
  const month = monthParam(req.params.month);
  const values = parseBody(planSchema, req.body);
  const userId = req.user!.id;

  const plan = await prisma.budgetPlan.upsert({
    where: { userId_month: { userId, month: monthStart(month) } },
    create: { userId, month: monthStart(month), ...values },
    update: values,
  });
  res.json({ plan: planJson(plan) });
});

// Sets (or changes) one category's budget for a month
budgetsRouter.put("/:month/:categoryId", async (req, res) => {
  const month = monthParam(req.params.month);
  const { amount } = parseBody(amountSchema, req.body);
  const userId = req.user!.id;
  const category = await budgetableCategory(userId, req.params.categoryId);

  const budget = await prisma.budget.upsert({
    where: {
      userId_categoryId_month: { userId, categoryId: category.id, month: monthStart(month) },
    },
    create: { userId, categoryId: category.id, month: monthStart(month), amount },
    update: { amount },
  });

  res.json({ categoryId: category.id, month, amount: budget.amount.toFixed(2) });
});

// Removes one category's budget for a month (fine if there wasn't one)
budgetsRouter.delete("/:month/:categoryId", async (req, res) => {
  const month = monthParam(req.params.month);
  const userId = req.user!.id;
  const id = z.uuid().safeParse(req.params.categoryId);
  const category = id.success
    ? await prisma.category.findFirst({ where: { id: id.data, userId } })
    : null;
  if (!category) throw new HttpError(404, "Category not found");

  await prisma.budget.deleteMany({
    where: { userId, categoryId: category.id, month: monthStart(month) },
  });
  res.status(204).end();
});

// Copies last month's budgets into this month. Categories that already have a
// budget this month keep it, and archived categories are left out.
budgetsRouter.post("/:month/copy-previous", async (req, res) => {
  const month = monthParam(req.params.month);
  const userId = req.user!.id;

  const previous = await prisma.budget.findMany({
    where: {
      userId,
      month: monthStart(previousMonth(month)),
      category: { archivedAt: null, group: { not: "INCOME" } },
    },
  });

  const { count } = await prisma.budget.createMany({
    data: previous.map((b) => ({
      userId,
      categoryId: b.categoryId,
      month: monthStart(month),
      amount: b.amount,
    })),
    skipDuplicates: true, // keep budgets already set this month
  });

  res.json({ copied: count });
});

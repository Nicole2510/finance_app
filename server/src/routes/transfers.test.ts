import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { prisma } from "../db.js";
import { as, resetDb } from "../test/helpers.js";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const alice = as("user_alice");
const bob = as("user_bob");

type User = ReturnType<typeof as>;

async function addAccount(user: User, name: string, type: string, openingBalance = "1000.00") {
  const { body } = await user.post("/api/accounts", {
    name,
    type,
    openingBalance,
    openingDate: "2026-10-01",
  });
  return body.id as string;
}

// A chequing, a savings and an investment account, each starting at $1,000
async function setUp(user: User) {
  return {
    chequing: await addAccount(user, "Everyday", "CHEQUING"),
    savings: await addAccount(user, "Rainy day", "SAVINGS"),
    investing: await addAccount(user, "Long term", "INVESTMENT"),
  };
}

async function balances(user: User) {
  const { body } = await user.get("/api/accounts");
  return Object.fromEntries(
    body.map((a: { id: string; currentBalance: string }) => [a.id, a.currentBalance]),
  );
}

function transfer(user: User, from: string, to: string, extra: object = {}) {
  return user.post("/api/transactions", {
    type: "TRANSFER",
    amount: "200.00",
    date: "2026-11-05",
    accountId: from,
    toAccountId: to,
    ...extra,
  });
}

describe("adding a transfer", () => {
  it("moves money out of one account and into the other", async () => {
    const { chequing, savings } = await setUp(alice);

    const res = await transfer(alice, chequing, savings, { notes: "Monthly top-up" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      type: "TRANSFER",
      amount: "200.00",
      notes: "Monthly top-up",
      account: { id: chequing, name: "Everyday" },
      toAccount: { id: savings, name: "Rainy day", type: "SAVINGS" },
      category: null,
    });
    const after = await balances(alice);
    expect(after[chequing]).toBe("800.00");
    expect(after[savings]).toBe("1200.00");
  });

  it("pays a credit card bill without counting it as spending", async () => {
    const { chequing } = await setUp(alice);
    const card = await addAccount(alice, "Card", "CREDIT_CARD", "-300.00");

    await transfer(alice, chequing, card, { amount: "300.00" });

    const after = await balances(alice);
    expect(after[chequing]).toBe("700.00");
    expect(after[card]).toBe("0.00");
    const { body: history } = await alice.get("/api/budgets/2026-11/history?months=1");
    expect(history.months[0].spent).toBe("0.00");
  });

  it("only counts toward each account from its opening date", async () => {
    const { chequing } = await setUp(alice);
    const { body: later } = await alice.post("/api/accounts", {
      name: "New savings",
      type: "SAVINGS",
      openingBalance: "0.00",
      openingDate: "2026-12-01",
    });

    // Before the savings account opened: already in its opening balance
    await transfer(alice, chequing, later.id, { date: "2026-11-05" });

    const after = await balances(alice);
    expect(after[chequing]).toBe("800.00");
    expect(after[later.id]).toBe("0.00");
  });

  it.each<[object, string]>([
    [{ toAccountId: undefined }, "no To account"],
    [{ toAccountId: "not-an-id" }, "malformed To account"],
    [{ amount: "0" }, "zero amount"],
    [{ categoryId: "6f1c2b9e-1111-4c1a-9a1a-111111111111" }, "a category"],
    [{ debtId: "6f1c2b9e-1111-4c1a-9a1a-111111111111" }, "a debt"],
    [{ incomeSourceId: "6f1c2b9e-1111-4c1a-9a1a-111111111111" }, "an income source"],
  ])("rejects %o (%s)", async (change) => {
    const { chequing, savings } = await setUp(alice);

    const res = await transfer(alice, chequing, savings, change);

    expect(res.status).toBe(400);
    expect(await prisma.transaction.count()).toBe(0);
  });

  it("rejects the same account on both sides", async () => {
    const { chequing } = await setUp(alice);

    const res = await transfer(alice, chequing, chequing);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Choose two different accounts");
  });

  it("rejects an archived account on either side", async () => {
    const { chequing, savings } = await setUp(alice);
    await alice.patch(`/api/accounts/${savings}`, { archived: true });

    expect((await transfer(alice, chequing, savings)).status).toBe(400);
    expect((await transfer(alice, savings, chequing)).status).toBe(400);
  });

  it("refuses another user's account on either side", async () => {
    const { chequing } = await setUp(alice);
    const bobs = await addAccount(bob, "Bob's", "SAVINGS");

    expect((await transfer(alice, chequing, bobs)).status).toBe(400);
    expect((await transfer(alice, bobs, chequing)).status).toBe(400);
    expect(await prisma.transaction.count()).toBe(0);
  });

  it("isn't allowed by the database without a To account", async () => {
    const { chequing } = await setUp(alice);
    const user = await prisma.user.findFirstOrThrow();

    await expect(
      prisma.transaction.create({
        data: {
          type: "TRANSFER",
          amount: "10",
          date: new Date("2026-11-05"),
          userId: user.id,
          accountId: chequing,
        },
      }),
    ).rejects.toThrow();
  });
});

describe("listing transfers", () => {
  it("shows a transfer under both of its accounts", async () => {
    const { chequing, savings, investing } = await setUp(alice);
    await transfer(alice, chequing, savings);

    const from = await alice.get(`/api/transactions?accountId=${chequing}`);
    const to = await alice.get(`/api/transactions?accountId=${savings}`);
    const other = await alice.get(`/api/transactions?accountId=${investing}`);

    expect(from.body).toHaveLength(1);
    expect(to.body).toHaveLength(1);
    expect(other.body).toHaveLength(0);
  });
});

describe("editing a transfer", () => {
  it("changes the amount, and both balances follow", async () => {
    const { chequing, savings } = await setUp(alice);
    const { body: tx } = await transfer(alice, chequing, savings);

    const res = await alice.patch(`/api/transactions/${tx.id}`, { amount: "50.00" });

    expect(res.status).toBe(200);
    const after = await balances(alice);
    expect(after[chequing]).toBe("950.00");
    expect(after[savings]).toBe("1050.00");
  });

  it("swaps From and To", async () => {
    const { chequing, savings } = await setUp(alice);
    const { body: tx } = await transfer(alice, chequing, savings);

    const res = await alice.patch(`/api/transactions/${tx.id}`, {
      accountId: savings,
      toAccountId: chequing,
    });

    expect(res.status).toBe(200);
    const after = await balances(alice);
    expect(after[chequing]).toBe("1200.00");
    expect(after[savings]).toBe("800.00");
  });

  it("moves it to a different To account", async () => {
    const { chequing, savings, investing } = await setUp(alice);
    const { body: tx } = await transfer(alice, chequing, savings);

    await alice.patch(`/api/transactions/${tx.id}`, { toAccountId: investing });

    const after = await balances(alice);
    expect(after[savings]).toBe("1000.00");
    expect(after[investing]).toBe("1200.00");
  });

  it("still allows editing after one of its accounts is archived", async () => {
    const { chequing, savings } = await setUp(alice);
    const { body: tx } = await transfer(alice, chequing, savings);
    await alice.patch(`/api/accounts/${savings}`, { archived: true });

    const res = await alice.patch(`/api/transactions/${tx.id}`, { notes: "Old one" });

    expect(res.status).toBe(200);
  });

  it.each<[object, string]>([
    [{ type: "EXPENSE" }, "turning it into an expense"],
    [{ categoryId: "6f1c2b9e-1111-4c1a-9a1a-111111111111" }, "adding a category"],
    [{ amount: "-5" }, "negative amount"],
  ])("rejects %o (%s)", async (change) => {
    const { chequing, savings } = await setUp(alice);
    const { body: tx } = await transfer(alice, chequing, savings);

    const res = await alice.patch(`/api/transactions/${tx.id}`, change);

    expect(res.status).toBe(400);
    const stored = await prisma.transaction.findUniqueOrThrow({ where: { id: tx.id } });
    expect(stored.type).toBe("TRANSFER");
    expect(stored.amount.toFixed(2)).toBe("200.00");
  });

  it("rejects making both sides the same account", async () => {
    const { chequing, savings } = await setUp(alice);
    const { body: tx } = await transfer(alice, chequing, savings);

    const res = await alice.patch(`/api/transactions/${tx.id}`, { toAccountId: chequing });

    expect(res.status).toBe(400);
  });
});

describe("deleting a transfer", () => {
  it("puts both balances back", async () => {
    const { chequing, savings } = await setUp(alice);
    const { body: tx } = await transfer(alice, chequing, savings);

    await alice.delete(`/api/transactions/${tx.id}`);

    const after = await balances(alice);
    expect(after[chequing]).toBe("1000.00");
    expect(after[savings]).toBe("1000.00");
  });

  it("keeps an account with transfers into it from being deleted", async () => {
    const { chequing, savings } = await setUp(alice);
    await transfer(alice, chequing, savings);

    const res = await alice.delete(`/api/accounts/${savings}`);

    expect(res.status).toBe(409);
  });

  it("blocks moving the To account's opening date past a transfer", async () => {
    const { chequing, savings } = await setUp(alice);
    await transfer(alice, chequing, savings);

    const res = await alice.patch(`/api/accounts/${savings}`, { openingDate: "2026-11-10" });

    expect(res.status).toBe(409);
  });
});

describe("transfers in the budget", () => {
  it("adds up what was moved into savings and investments that month", async () => {
    const { chequing, savings, investing } = await setUp(alice);
    const card = await addAccount(alice, "Card", "CREDIT_CARD", "0.00");
    await transfer(alice, chequing, savings, { amount: "150.00" });
    await transfer(alice, chequing, savings, { amount: "50.00", date: "2026-11-30" });
    await transfer(alice, chequing, investing, { amount: "75.00" });
    await transfer(alice, chequing, card, { amount: "40.00" }); // not saving
    await transfer(alice, chequing, savings, { amount: "999.00", date: "2026-12-01" }); // next month
    await transfer(alice, savings, chequing, { amount: "20.00" }); // taken out, not saved

    const { body } = await alice.get("/api/budgets/2026-11");

    expect(body.saved).toEqual({ savings: "200.00", investments: "75.00" });
  });

  it("isn't counted as spending", async () => {
    const { chequing, savings } = await setUp(alice);
    await transfer(alice, chequing, savings);

    const { body: history } = await alice.get("/api/budgets/2026-11/history?months=1");

    expect(history.months[0].spent).toBe("0.00");
    expect(history.categories).toEqual([]);
  });

  it("is $0 with no transfers", async () => {
    await setUp(alice);
    const { body } = await alice.get("/api/budgets/2026-11");
    expect(body.saved).toEqual({ savings: "0.00", investments: "0.00" });
  });
});

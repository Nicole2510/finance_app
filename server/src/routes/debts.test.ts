import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { prisma } from "../db.js";
import { as, createTestAccount, resetDb } from "../test/helpers.js";

beforeEach(resetDb);
afterAll(() => prisma.$disconnect());

const alice = as("user_alice");
const bob = as("user_bob");

const loan = {
  direction: "OWED_BY_ME",
  name: "Car loan",
  counterparty: "Maple Bank",
  startAmount: "15000",
  startDate: "2026-01-15",
  interestRate: "6.9",
  minPayment: "310",
  dueDay: 15,
};

async function createDebt(body: object = loan, user = alice) {
  const res = await user.post("/api/debts", body);
  expect(res.status).toBe(201);
  return res.body as { id: string };
}

// Adds a transaction linked to a debt straight to the database
// (recording repayments through the API comes in the next step)
async function link(debtId: string, type: "INCOME" | "EXPENSE", amount: string) {
  const debt = await prisma.debt.findUniqueOrThrow({ where: { id: debtId } });
  const account = await createTestAccount(debt.userId);
  const category = await prisma.category.create({
    data: {
      name: `${type} ${Math.random()}`,
      group: type === "INCOME" ? "INCOME" : "DEBT",
      userId: debt.userId,
    },
  });
  return prisma.transaction.create({
    data: {
      type,
      amount,
      date: new Date("2026-02-15"),
      userId: debt.userId,
      accountId: account.id,
      categoryId: category.id,
      debtId,
    },
  });
}

async function find(id: string, user = alice) {
  const res = await user.get("/api/debts?includeArchived=true");
  return res.body.find((d: { id: string }) => d.id === id);
}

describe("creating debts", () => {
  it("starts empty for a new user", async () => {
    const res = await alice.get("/api/debts");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("creates a debt with nothing repaid yet", async () => {
    const res = await alice.post("/api/debts", loan);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      direction: "OWED_BY_ME",
      name: "Car loan",
      counterparty: "Maple Bank",
      startAmount: "15000.00",
      startDate: "2026-01-15",
      interestRate: "6.90",
      minPayment: "310.00",
      dueDay: 15,
      repaid: "0.00",
      left: "15000.00",
      archivedAt: null,
    });
  });

  it("only needs a direction, name, amount and start date", async () => {
    const res = await alice.post("/api/debts", {
      direction: "OWED_TO_ME",
      name: "Lent for a trip",
      startAmount: "600",
      startDate: "2026-11-01",
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      counterparty: null,
      interestRate: null,
      minPayment: null,
      dueDay: null,
    });
  });

  it("treats a blank 'who it's with' as not set", async () => {
    const res = await alice.post("/api/debts", { ...loan, counterparty: "   " });

    expect(res.status).toBe(201);
    expect(res.body.counterparty).toBeNull();
  });

  it.each([
    ["no name", { name: "" }],
    ["an unknown direction", { direction: "SIDEWAYS" }],
    ["a zero amount", { startAmount: "0" }],
    ["a negative amount", { startAmount: "-100" }],
    ["an amount with 3 decimals", { startAmount: "10.005" }],
    ["an invalid date", { startDate: "2026-02-30" }],
    ["interest over 100%", { interestRate: "101" }],
    ["negative interest", { interestRate: "-1" }],
    ["a zero minimum payment", { minPayment: "0" }],
    ["due day 0", { dueDay: 0 }],
    ["due day 32", { dueDay: 32 }],
    ["a fractional due day", { dueDay: 1.5 }],
    ["an unknown field", { colour: "red" }],
  ])("rejects %s", async (_label, change) => {
    const res = await alice.post("/api/debts", { ...loan, ...change });

    expect(res.status).toBe(400);
    expect(res.body.error).toEqual(expect.any(String));
  });

  it("allows 0% interest", async () => {
    const res = await alice.post("/api/debts", { ...loan, interestRate: "0" });

    expect(res.status).toBe(201);
    expect(res.body.interestRate).toBe("0.00");
  });
});

describe("what's left to pay", () => {
  it("takes payments out of money you owe", async () => {
    const { id } = await createDebt();
    await link(id, "EXPENSE", "310");
    await link(id, "EXPENSE", "400.50");

    expect(await find(id)).toMatchObject({ repaid: "710.50", left: "14289.50" });
  });

  it("doesn't count the loan arriving as income as a repayment", async () => {
    const { id } = await createDebt();
    await link(id, "INCOME", "15000");

    expect(await find(id)).toMatchObject({ repaid: "0.00", left: "15000.00" });
  });

  it("takes money coming back out of money you lent", async () => {
    const { id } = await createDebt({ ...loan, direction: "OWED_TO_ME", startAmount: "600" });
    await link(id, "INCOME", "150");
    await link(id, "EXPENSE", "600"); // lending it out doesn't count

    expect(await find(id)).toMatchObject({ repaid: "150.00", left: "450.00" });
  });

  it("shows 0 left, not a negative amount, when overpaid", async () => {
    const { id } = await createDebt({ ...loan, startAmount: "100" });
    await link(id, "EXPENSE", "120");

    expect(await find(id)).toMatchObject({ repaid: "120.00", left: "0.00" });
  });

  it("keeps each debt's repayments separate", async () => {
    const car = await createDebt();
    const student = await createDebt({ ...loan, name: "Student loan", startAmount: "6000" });
    await link(car.id, "EXPENSE", "310");
    await link(student.id, "EXPENSE", "150");

    expect((await find(car.id)).left).toBe("14690.00");
    expect((await find(student.id)).left).toBe("5850.00");
  });
});

describe("editing debts", () => {
  it("changes only the fields sent", async () => {
    const { id } = await createDebt();

    const res = await alice.patch(`/api/debts/${id}`, { name: "Car", dueDay: 1 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: "Car", dueDay: 1, startAmount: "15000.00" });
  });

  it("can clear optional fields", async () => {
    const { id } = await createDebt();

    const res = await alice.patch(`/api/debts/${id}`, {
      interestRate: null,
      minPayment: null,
      dueDay: null,
    });

    expect(res.body).toMatchObject({ interestRate: null, minPayment: null, dueDay: null });
  });

  it("keeps what's been repaid in the response", async () => {
    const { id } = await createDebt();
    await link(id, "EXPENSE", "310");

    const res = await alice.patch(`/api/debts/${id}`, { name: "Car" });

    expect(res.body).toMatchObject({ repaid: "310.00", left: "14690.00" });
  });

  it("archives and restores, hiding archived debts by default", async () => {
    const { id } = await createDebt();

    await alice.patch(`/api/debts/${id}`, { archived: true });
    expect((await alice.get("/api/debts")).body).toEqual([]);
    expect((await find(id)).archivedAt).not.toBeNull();

    await alice.patch(`/api/debts/${id}`, { archived: false });
    expect((await alice.get("/api/debts")).body).toHaveLength(1);
  });

  it("can change direction while nothing is linked", async () => {
    const { id } = await createDebt();

    const res = await alice.patch(`/api/debts/${id}`, { direction: "OWED_TO_ME" });

    expect(res.status).toBe(200);
    expect(res.body.direction).toBe("OWED_TO_ME");
  });

  it("can't change direction once transactions are linked", async () => {
    const { id } = await createDebt();
    await link(id, "EXPENSE", "310");

    const res = await alice.patch(`/api/debts/${id}`, { direction: "OWED_TO_ME" });

    expect(res.status).toBe(409);
    expect((await find(id)).direction).toBe("OWED_BY_ME");
  });

  it("rejects invalid changes", async () => {
    const { id } = await createDebt();

    const res = await alice.patch(`/api/debts/${id}`, { startAmount: "0" });

    expect(res.status).toBe(400);
  });
});

describe("deleting debts", () => {
  it("deletes a debt with no transactions", async () => {
    const { id } = await createDebt();

    const res = await alice.delete(`/api/debts/${id}`);

    expect(res.status).toBe(204);
    expect(await find(id)).toBeUndefined();
  });

  it("won't delete a debt that has transactions", async () => {
    const { id } = await createDebt();
    await link(id, "EXPENSE", "310");

    const res = await alice.delete(`/api/debts/${id}`);

    expect(res.status).toBe(409);
    expect(await find(id)).toBeDefined();
  });
});

describe("privacy", () => {
  it("only lists your own debts", async () => {
    await createDebt();

    expect((await bob.get("/api/debts")).body).toEqual([]);
  });

  it("can't edit or delete someone else's debt", async () => {
    const { id } = await createDebt();

    expect((await bob.patch(`/api/debts/${id}`, { name: "Mine" })).status).toBe(404);
    expect((await bob.delete(`/api/debts/${id}`)).status).toBe(404);
    expect((await find(id)).name).toBe("Car loan");
  });

  it("needs you to be signed in", async () => {
    const { default: request } = await import("supertest");
    const { app } = await import("../app.js");

    expect((await request(app).get("/api/debts")).status).toBe(401);
  });
});

describe("recording repayments", () => {
  // A signed-in user's account and categories, ready to add transactions
  async function setUp(user = alice) {
    const { body: account } = await user.post("/api/accounts", {
      name: "Chequing",
      type: "CHEQUING",
      openingBalance: "1000",
      openingDate: "2026-01-01",
    });
    const { body: categories } = await user.get("/api/categories");
    const find = (name: string) => categories.find((c: { name: string }) => c.name === name).id;
    return { account, debtPayments: find("Debt Payments"), salary: find("Salary") };
  }

  const repayment = (accountId: string, categoryId: string, debtId: string | null) => ({
    type: "EXPENSE",
    amount: "310",
    date: "2026-02-15",
    accountId,
    categoryId,
    debtId,
  });

  it("links a transaction to a debt and lowers what's left", async () => {
    const { account, debtPayments } = await setUp();
    const { id } = await createDebt();

    const res = await alice.post("/api/transactions", repayment(account.id, debtPayments, id));

    expect(res.status).toBe(201);
    expect(res.body.debt).toEqual({ id, name: "Car loan", direction: "OWED_BY_ME" });
    expect((await find(id)).left).toBe("14690.00");
  });

  it("still takes the money out of the account", async () => {
    const { account, debtPayments } = await setUp();
    const { id } = await createDebt();

    await alice.post("/api/transactions", repayment(account.id, debtPayments, id));

    const accounts = (await alice.get("/api/accounts")).body;
    expect(accounts[0].currentBalance).toBe("690.00");
  });

  it("leaves ordinary transactions unlinked", async () => {
    const { account, debtPayments } = await setUp();
    const { debtId: _, ...plain } = repayment(account.id, debtPayments, null);

    const res = await alice.post("/api/transactions", plain);

    expect(res.status).toBe(201);
    expect(res.body.debt).toBeNull();
  });

  it("lists one debt's repayments", async () => {
    const { account, debtPayments } = await setUp();
    const car = await createDebt();
    const student = await createDebt({ ...loan, name: "Student loan" });
    await alice.post("/api/transactions", repayment(account.id, debtPayments, car.id));
    await alice.post("/api/transactions", repayment(account.id, debtPayments, student.id));
    await alice.post("/api/transactions", repayment(account.id, debtPayments, null));

    const res = await alice.get(`/api/transactions?debtId=${car.id}`);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].debt.id).toBe(car.id);
  });

  it("can link, move and unlink a transaction by editing it", async () => {
    const { account, debtPayments } = await setUp();
    const car = await createDebt();
    const student = await createDebt({ ...loan, name: "Student loan", startAmount: "6000" });
    const { body: t } = await alice.post(
      "/api/transactions",
      repayment(account.id, debtPayments, null),
    );

    await alice.patch(`/api/transactions/${t.id}`, { debtId: car.id });
    expect((await find(car.id)).left).toBe("14690.00");

    await alice.patch(`/api/transactions/${t.id}`, { debtId: student.id });
    expect((await find(car.id)).left).toBe("15000.00");
    expect((await find(student.id)).left).toBe("5690.00");

    await alice.patch(`/api/transactions/${t.id}`, { debtId: null });
    expect((await find(student.id)).left).toBe("6000.00");
  });

  it("frees up what's left when a repayment is deleted", async () => {
    const { account, debtPayments } = await setUp();
    const { id } = await createDebt();
    const { body: t } = await alice.post(
      "/api/transactions",
      repayment(account.id, debtPayments, id),
    );

    await alice.delete(`/api/transactions/${t.id}`);

    expect((await find(id)).left).toBe("15000.00");
  });

  it("can link the loan money arriving as income, without counting it as repaid", async () => {
    const { account, salary } = await setUp();
    const { id } = await createDebt();

    const res = await alice.post("/api/transactions", {
      ...repayment(account.id, salary, id),
      type: "INCOME",
      amount: "15000",
    });

    expect(res.status).toBe(201);
    expect((await find(id)).left).toBe("15000.00");
  });

  it("won't link to someone else's debt", async () => {
    const { account, debtPayments } = await setUp();
    const { id } = await createDebt(loan, bob);

    const res = await alice.post("/api/transactions", repayment(account.id, debtPayments, id));

    expect(res.status).toBe(400);
    expect((await find(id, bob)).left).toBe("15000.00");
  });

  it("won't link to an archived debt", async () => {
    const { account, debtPayments } = await setUp();
    const { id } = await createDebt();
    await alice.patch(`/api/debts/${id}`, { archived: true });

    const res = await alice.post("/api/transactions", repayment(account.id, debtPayments, id));

    expect(res.status).toBe(400);
  });

  it("keeps old repayments editable after their debt is archived", async () => {
    const { account, debtPayments } = await setUp();
    const { id } = await createDebt();
    const { body: t } = await alice.post(
      "/api/transactions",
      repayment(account.id, debtPayments, id),
    );
    await alice.patch(`/api/debts/${id}`, { archived: true });

    const res = await alice.patch(`/api/transactions/${t.id}`, { debtId: id, amount: "300" });

    expect(res.status).toBe(200);
    expect((await find(id)).left).toBe("14700.00");
  });

  it("rejects a debt id that isn't an id", async () => {
    const { account, debtPayments } = await setUp();

    const res = await alice.post(
      "/api/transactions",
      repayment(account.id, debtPayments, "not-an-id"),
    );

    expect(res.status).toBe(400);
  });
});

describe("lending from an account", () => {
  const lend = (accountId?: string) => ({
    direction: "OWED_TO_ME",
    name: "Lent for a trip",
    counterparty: "A friend",
    startAmount: "600",
    startDate: "2026-11-01",
    ...(accountId ? { accountId } : {}),
  });

  async function account(user = alice, name = "Chequing") {
    const { body } = await user.post("/api/accounts", {
      name,
      type: "CHEQUING",
      openingBalance: "1000",
      openingDate: "2026-01-01",
    });
    return body as { id: string };
  }

  async function balance(id: string, user = alice) {
    const list = (await user.get("/api/accounts?includeArchived=true")).body;
    return list.find((a: { id: string }) => a.id === id).currentBalance;
  }

  const moneyBack = (id: string, accountId: string, amount = "150") =>
    alice.post(`/api/debts/${id}/money-back`, { amount, date: "2026-12-01", accountId });

  it("takes the money out of the account it came from", async () => {
    const from = await account();

    const res = await alice.post("/api/debts", lend(from.id));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ fromAccountId: from.id, left: "600.00", repaid: "0.00" });
    expect(await balance(from.id)).toBe("400.00");
  });

  it("doesn't count lending as spending or income", async () => {
    const from = await account();
    const { body: debt } = await alice.post("/api/debts", lend(from.id));
    await moneyBack(debt.id, from.id);

    const lending = await prisma.transaction.findMany({ where: { debtId: debt.id } });
    expect(lending.map((t) => t.type).sort()).toEqual(["LEND_BACK", "LEND_OUT"]);
    expect(lending.every((t) => t.categoryId === null)).toBe(true);
  });

  it("can still track an old loan without an account", async () => {
    const res = await alice.post("/api/debts", lend());

    expect(res.status).toBe(201);
    expect(res.body.fromAccountId).toBeNull();
  });

  it("only lets money you lend come from an account", async () => {
    const from = await account();

    const res = await alice.post("/api/debts", { ...loan, accountId: from.id });

    expect(res.status).toBe(400);
    expect(await prisma.debt.count()).toBe(0);
  });

  it.each([
    ["someone else's account", async () => (await account(bob)).id],
    [
      "an archived account",
      async () => {
        const a = await account();
        await alice.patch(`/api/accounts/${a.id}`, { archived: true });
        return a.id;
      },
    ],
  ])("won't lend from %s", async (_label, makeAccount) => {
    const res = await alice.post("/api/debts", lend(await makeAccount()));

    expect(res.status).toBe(400);
    expect(await prisma.debt.count()).toBe(0);
  });

  it("puts money back into the account you choose", async () => {
    const from = await account();
    const savings = await account(alice, "Savings");
    const { body: debt } = await alice.post("/api/debts", lend(from.id));

    const res = await moneyBack(debt.id, savings.id);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ repaid: "150.00", left: "450.00" });
    expect(await balance(from.id)).toBe("400.00");
    expect(await balance(savings.id)).toBe("1150.00");
  });

  it("shows money back in the debt's transactions", async () => {
    const from = await account();
    const { body: debt } = await alice.post("/api/debts", lend(from.id));
    await moneyBack(debt.id, from.id);

    const list = (await alice.get(`/api/transactions?debtId=${debt.id}`)).body;

    expect(list.map((t: { type: string }) => t.type).sort()).toEqual(["LEND_BACK", "LEND_OUT"]);
  });

  it("only takes money back on money you lent, and not when archived", async () => {
    const from = await account();
    const owed = await createDebt();
    const { body: lent } = await alice.post("/api/debts", lend(from.id));
    await alice.patch(`/api/debts/${lent.id}`, { archived: true });

    expect((await moneyBack(owed.id, from.id)).status).toBe(400);
    expect((await moneyBack(lent.id, from.id)).status).toBe(400);
  });

  it("won't take money back for someone else's debt", async () => {
    const from = await account();
    const { body: debt } = await alice.post("/api/debts", lend(from.id));

    const res = await bob.post(`/api/debts/${debt.id}/money-back`, {
      amount: "10",
      date: "2026-12-01",
      accountId: from.id,
    });

    expect(res.status).toBe(404);
  });

  it("moves the money that left when the amount lent is edited", async () => {
    const from = await account();
    const { body: debt } = await alice.post("/api/debts", lend(from.id));

    const res = await alice.patch(`/api/debts/${debt.id}`, { startAmount: "700" });

    expect(res.body.left).toBe("700.00");
    expect(await balance(from.id)).toBe("300.00");
  });

  it("won't edit lending as an ordinary transaction", async () => {
    const from = await account();
    const { body: debt } = await alice.post("/api/debts", lend(from.id));
    const [t] = (await alice.get(`/api/transactions?debtId=${debt.id}`)).body;

    const res = await alice.patch(`/api/transactions/${t.id}`, { amount: "1" });

    expect(res.status).toBe(400);
  });

  it("deleting the debt puts the account back as it was", async () => {
    const from = await account();
    const { body: debt } = await alice.post("/api/debts", lend(from.id));
    await moneyBack(debt.id, from.id);

    const res = await alice.delete(`/api/debts/${debt.id}`);

    expect(res.status).toBe(204);
    expect(await balance(from.id)).toBe("1000.00");
    expect(await prisma.transaction.count()).toBe(0);
  });

  it("can't change who owes whom once money has moved", async () => {
    const from = await account();
    const { body: debt } = await alice.post("/api/debts", lend(from.id));

    const res = await alice.patch(`/api/debts/${debt.id}`, { direction: "OWED_BY_ME" });

    expect(res.status).toBe(409);
  });
});

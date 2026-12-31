// Shapes returned by the API

// SAVINGS, DEBT and INVESTMENTS together make up the "20%" in 50/30/20
export type CategoryGroup = 'NEEDS' | 'WANTS' | 'SAVINGS' | 'DEBT' | 'INVESTMENTS' | 'INCOME'

export type Category = {
  id: string
  name: string
  emoji: string | null
  group: CategoryGroup
  archivedAt: string | null
}

export type IncomeSource = {
  id: string
  name: string
  emoji: string | null
  archivedAt: string | null
}

// Defines the allowed account types in the frontend
export type AccountType = 'CHEQUING' | 'SAVINGS' | 'CREDIT_CARD' | 'CASH' | 'INVESTMENT'

// Money is represented as strings to preserve decimal precision.
// Defines the properties and their types for an account object.
export type Account = {
  id: string
  name: string
  type: AccountType
  openingBalance: string
  openingDate: string // "YYYY-MM-DD"
  currentBalance: string
  creditLimit: string | null // credit cards only: the most you can owe
  archivedAt: string | null
  updatedAt: string
}

// Income and expenses are entered by hand; adjustments come from reconciling
export type EntryType = 'INCOME' | 'EXPENSE'

// A transaction comes with the names of what it belongs to, so lists can show them
export type Transaction = {
  id: string
  // Lending moves money to and from someone you lent it to (no category).
  // A transfer moves it between two of your accounts (no category).
  type: EntryType | 'ADJUSTMENT' | 'LEND_OUT' | 'LEND_BACK' | 'TRANSFER'
  // Positive for income and expenses (type gives the direction);
  // adjustments carry their own sign, e.g. "-3.15"
  amount: string
  date: string // "YYYY-MM-DD"
  notes: string | null
  account: { id: string; name: string } // for a transfer, where the money left
  toAccount: { id: string; name: string; type: AccountType } | null // where a transfer went
  category: { id: string; name: string; emoji: string | null; group: CategoryGroup } | null
  incomeSource: { id: string; name: string } | null
  debt: { id: string; name: string; direction: DebtDirection } | null // what it repays
}

// Money you owe (a loan) or money someone owes you. Credit cards are accounts.
export type DebtDirection = 'OWED_BY_ME' | 'OWED_TO_ME'

export type Debt = {
  id: string
  direction: DebtDirection
  name: string
  counterparty: string | null // who it's with
  startAmount: string
  startDate: string // "YYYY-MM-DD"
  interestRate: string | null // yearly %, e.g. "6.90"
  minPayment: string | null
  dueDay: number | null // 1–31
  repaid: string // worked out by the server from linked transactions
  left: string // never below zero
  fromAccountId: string | null // lent money: the account it left
  archivedAt: string | null
  updatedAt: string
}

// One spending category on the Budgets page, for one month
export type BudgetLine = {
  id: string // the category's id
  name: string
  emoji: string | null
  group: CategoryGroup
  archived: boolean
  budget: string | null // null when no budget is set
  spent: string
}

// A month's income: expected (from pay schedules) and received (income
// transactions), two separate figures
export type MonthIncome = {
  expected: string
  received: string
  paydays: { date: string; amount: string; source: string }[]
}

// Money moved into savings and investment accounts in a month (transfers)
export type MonthSaved = { savings: string; investments: string }

export type BudgetMonth = {
  month: string
  categories: BudgetLine[]
  income: MonthIncome
  saved: MonthSaved
}

// The 50/30/20 split a month uses (from the month it started)
export type BudgetPlan = {
  from: string // e.g. "2026-11"
  needsPct: number
  wantsPct: number
  savingsPct: number
}

// How often a pay schedule pays (see PayFrequency on the server)
export type PayFrequency = 'WEEKS' | 'MONTHS' | 'TWICE_A_MONTH'

// What an income source pays and when, from its first payday on
export type PaySchedule = {
  id: string
  startsOn: string // first payday, "YYYY-MM-DD"
  endsOn: string | null // last payday, if it has ended
  amount: string // per paycheque
  frequency: PayFrequency
  interval: number | null // every N weeks or months
  dayOne: number | null // twice a month only
  dayTwo: number | null // twice a month only (31 = last day)
}

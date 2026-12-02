import { accountTypes } from './accountTypes'
import { PLAN_TABS, totals } from './budgets'
import { sumAmounts } from './money'
import type { Account, AccountType, BudgetLine, MonthIncome } from './types'

// Money strings as whole cents, so comparisons are exact
const cents = (amount: string) => Math.round(Number(amount) * 100)
const money = (c: number) => (c / 100).toFixed(2)

const active = (accounts: Account[]) => accounts.filter((a) => a.archivedAt === null)

// Everything in your accounts minus what's owed on cards (cards are stored
// negative), active accounts only
export function netWorth(accounts: Account[]) {
  return sumAmounts(active(accounts).map((a) => a.currentBalance))
}

// Subtotals per account type, in the usual order, leaving out empty types
export function accountGroups(accounts: Account[]) {
  return (Object.keys(accountTypes) as AccountType[]).flatMap((type) => {
    const inType = active(accounts).filter((a) => a.type === type)
    if (inType.length === 0) return []
    return [
      {
        type,
        label: accountTypes[type].plural,
        total: sumAmounts(inType.map((a) => a.currentBalance)),
      },
    ]
  })
}

// The accounts in the order the card flips through them: everyday accounts
// with the most money first, then credit cards (active accounts only)
export function cardOrder(accounts: Account[]): Account[] {
  const byBalance = (a: Account, b: Account) => cents(b.currentBalance) - cents(a.currentBalance)
  const list = active(accounts)
  return [
    ...list.filter((a) => a.type !== 'CREDIT_CARD').sort(byBalance),
    ...list.filter((a) => a.type === 'CREDIT_CARD').sort(byBalance),
  ]
}

export type BucketSpend = {
  id: 'needs' | 'wants' | 'savings'
  label: string
  spent: string
  budgeted: string
  used: number | null // percent of the budget spent; null without a budget
  over: boolean
}

// Spent against budgeted for Needs, Wants and Savings & debt
export function buckets(lines: BudgetLine[]): BucketSpend[] {
  return (['needs', 'wants', 'savings'] as const).map((id) => {
    const tab = PLAN_TABS.find((t) => t.id === id)!
    const inBucket = lines.filter((l) => tab.groups!.includes(l.group))
    const spent = cents(sumAmounts(inBucket.map((l) => l.spent)))
    const budgeted = cents(totals(inBucket).budgeted)
    return {
      id,
      label: tab.label,
      spent: money(spent),
      budgeted: money(budgeted),
      used: budgeted > 0 ? Math.round((spent / budgeted) * 100) : null,
      over: budgeted > 0 && spent > budgeted,
    }
  })
}

// What's left of the money received this month, split for the gauge: the part
// still set aside in budgets, and the part no budget has claimed yet
export function leftToSpend(income: MonthIncome, lines: BudgetLine[]) {
  const spent = cents(sumAmounts(lines.map((l) => l.spent)))
  const left = cents(income.received) - spent
  const budgetLeft = Math.max(0, cents(totals(lines).remaining))
  const inBudgets = Math.min(budgetLeft, Math.max(0, left))
  return {
    spent: money(spent),
    left: money(left), // negative when more was spent than received
    inBudgets: money(inBudgets),
    unallocated: money(Math.max(0, left) - inBudgets),
  }
}

// The spending trend: the 6-month average, and this month against the
// average of the months before it (e.g. -8 = 8% lower)
export function spendingTrend(months: { spent: string }[]) {
  const all = months.map((m) => cents(m.spent))
  const average = all.length > 0 ? Math.round(all.reduce((a, b) => a + b, 0) / all.length) : 0
  const earlier = all.slice(0, -1)
  const earlierAverage =
    earlier.length > 0 ? earlier.reduce((a, b) => a + b, 0) / earlier.length : 0
  const latest = all.at(-1) ?? 0
  return {
    average: money(average),
    change:
      earlierAverage > 0 ? Math.round(((latest - earlierAverage) / earlierAverage) * 100) : null,
  }
}

// Each share's slice of this month's spending, in whole percents that add up
// to 100 (the biggest leftovers get the rounding)
export function spendShares(shares: BucketSpend[]) {
  const all = shares.map((s) => Math.max(0, cents(s.spent)))
  const total = all.reduce((a, b) => a + b, 0)
  if (total === 0) return shares.map((s) => ({ id: s.id, label: s.label, percent: 0 }))
  const exact = all.map((c) => (c / total) * 100)
  const percents = exact.map(Math.floor)
  const order = exact.map((_, i) => i).sort((a, b) => (exact[b] % 1) - (exact[a] % 1))
  const missing = 100 - percents.reduce((a, b) => a + b, 0)
  for (let k = 0; k < missing; k++) percents[order[k]]++
  return shares.map((s, i) => ({ id: s.id, label: s.label, percent: percents[i] }))
}

// Expected pay adding up through the month: one total per day (day 1 first)
export function incomeByDay(paydays: { date: string; amount: string }[], month: string) {
  const [year, mon] = month.split('-').map(Number)
  const days = new Date(year, mon, 0).getDate()
  const totals: number[] = []
  let running = 0
  for (let day = 1; day <= days; day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`
    running += paydays.filter((p) => p.date === date).reduce((a, p) => a + cents(p.amount), 0)
    totals.push(running / 100)
  }
  return totals
}

export type BudgetRow = {
  id: 'income' | BucketSpend['id']
  label: string
  budget: string // expected, for income
  actual: string // received, for income
  over: boolean // spent past the budget (never for income)
}

// Budget against actual for income and each share of spending
export function budgetVsActual(income: MonthIncome, lines: BudgetLine[]): BudgetRow[] {
  return [
    {
      id: 'income',
      label: 'Income',
      budget: money(cents(income.expected)),
      actual: money(cents(income.received)),
      over: false,
    },
    ...buckets(lines).map((b) => ({
      id: b.id,
      label: b.label,
      budget: b.budgeted,
      actual: b.spent,
      over: b.over,
    })),
  ]
}

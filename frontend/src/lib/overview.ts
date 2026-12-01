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

// The account shown on the card: the active non-card account holding the
// most money, else any active account
export function mainAccount(accounts: Account[]): Account | undefined {
  const list = active(accounts)
  const banking = list.filter((a) => a.type !== 'CREDIT_CARD')
  const pool = banking.length > 0 ? banking : list
  return [...pool].sort((a, b) => cents(b.currentBalance) - cents(a.currentBalance))[0]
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

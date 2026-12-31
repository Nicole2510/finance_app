import { sumAmounts } from './money'
import type { Account, Debt } from './types'

const clampPercent = (n: number) => Math.min(100, Math.max(0, Math.round(n)))

// How much of a debt has been repaid, 0–100
export function percentPaid(debt: Debt) {
  return clampPercent((Number(debt.repaid) / Number(debt.startAmount)) * 100)
}

// What's owed on a credit card. Cards are stored negative when owed, so
// "-790.00" → "790.00"; a card in credit owes nothing.
export function cardOwed(card: Account) {
  const owed = -Number(card.currentBalance)
  return owed > 0 ? owed.toFixed(2) : '0.00'
}

// How much of a card's limit is used, 0–100, or null if it has no limit
export function limitUsed(card: Account) {
  if (!card.creditLimit) return null
  return clampPercent((Number(cardOwed(card)) / Number(card.creditLimit)) * 100)
}

// The top card: everything you owe (loans and cards), and how much of the
// loans you've paid off so far
export function debtTotals(debts: Debt[], cards: Account[]) {
  const loans = debts.filter((d) => d.direction === 'OWED_BY_ME')
  const paidOff = sumAmounts(loans.map((d) => d.repaid))
  const started = Number(sumAmounts(loans.map((d) => d.startAmount)))
  return {
    owed: sumAmounts([...loans.map((d) => d.left), ...cards.map(cardOwed)]),
    paidOff,
    percent: started > 0 ? clampPercent((Number(paidOff) / started) * 100) : 0,
  }
}

// The next day a payment is due, as "YYYY-MM-DD", from today ("YYYY-MM-DD").
// Today counts. A due day past the end of a short month falls on its last day
// (the 31st is Feb 28th).
export function nextDueDate(dueDay: number, todayKey: string) {
  const [year, month, day] = todayKey.split('-').map(Number)
  const dueIn = (y: number, m: number) => Math.min(dueDay, new Date(y, m, 0).getDate()) // m is 1–12
  const pad = (n: number) => String(n).padStart(2, '0')

  if (day <= dueIn(year, month)) return `${year}-${pad(month)}-${pad(dueIn(year, month))}`
  const [y, m] = month === 12 ? [year + 1, 1] : [year, month + 1]
  return `${y}-${pad(m)}-${pad(dueIn(y, m))}`
}

// 1 → "1st", 2 → "2nd", 11 → "11th", 22 → "22nd"
export function ordinal(n: number) {
  const teen = n % 100 >= 11 && n % 100 <= 13
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10]
  return `${n}${suffix ?? 'th'}`
}

// Loans in the order to focus on: highest interest first (it costs the most),
// then the soonest next payment, then by name. No rate or due day goes last.
export function sortLoans(loans: Debt[], todayKey: string) {
  const rate = (d: Debt) => (d.interestRate === null ? -1 : Number(d.interestRate))
  const due = (d: Debt) => (d.dueDay === null ? '9999-99-99' : nextDueDate(d.dueDay, todayKey))
  return [...loans].sort(
    (a, b) => rate(b) - rate(a) || due(a).localeCompare(due(b)) || a.name.localeCompare(b.name),
  )
}

// Whole months from one "YYYY-MM-DD" to another: Jan 15 → Mar 14 is 1, → Mar 15 is 2
export function monthsBetween(from: string, to: string) {
  const [fy, fm, fd] = from.split('-').map(Number)
  const [ty, tm, td] = to.split('-').map(Number)
  const months = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0)
  return Math.max(0, months)
}

// "over 14 months", "over 1 month", or "in under a month"
export function overHowLong(from: string, to: string) {
  const months = monthsBetween(from, to)
  if (months === 0) return 'in under a month'
  return `over ${months} ${months === 1 ? 'month' : 'months'}`
}

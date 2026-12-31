import { describe, expect, it } from 'vitest'
import {
  cardOwed,
  debtTotals,
  limitUsed,
  nextDueDate,
  monthsBetween,
  ordinal,
  overHowLong,
  percentPaid,
  sortLoans,
} from './debts'
import type { Account, Debt } from './types'

const debt = (over: Partial<Debt> = {}): Debt => ({
  id: 'd1',
  direction: 'OWED_BY_ME',
  name: 'Car loan',
  counterparty: null,
  startAmount: '15000.00',
  startDate: '2026-01-15',
  interestRate: null,
  minPayment: null,
  dueDay: null,
  repaid: '0.00',
  left: '15000.00',
  fromAccountId: null,
  archivedAt: null,
  updatedAt: '2026-01-15T00:00:00Z',
  ...over,
})

const card = (balance: string, creditLimit: string | null = null): Account => ({
  id: 'c1',
  name: 'Visa',
  type: 'CREDIT_CARD',
  openingBalance: '0.00',
  openingDate: '2026-01-01',
  currentBalance: balance,
  creditLimit,
  archivedAt: null,
  updatedAt: '2026-01-01T00:00:00Z',
})

describe('percentPaid', () => {
  it('rounds to a whole percent', () => {
    expect(percentPaid(debt({ repaid: '5160.00', left: '9840.00' }))).toBe(34)
  })

  it('stays between 0 and 100', () => {
    expect(percentPaid(debt())).toBe(0)
    expect(percentPaid(debt({ repaid: '16000.00', left: '0.00' }))).toBe(100)
  })
})

describe('credit cards', () => {
  it('reads a negative balance as what you owe', () => {
    expect(cardOwed(card('-790.00'))).toBe('790.00')
  })

  it('owes nothing when the card is in credit', () => {
    expect(cardOwed(card('25.00'))).toBe('0.00')
    expect(cardOwed(card('0.00'))).toBe('0.00')
  })

  it('works out how much of the limit is used', () => {
    expect(limitUsed(card('-790.00', '3000.00'))).toBe(26)
    expect(limitUsed(card('-3500.00', '3000.00'))).toBe(100) // over the limit
  })

  it('has no limit percent without a limit', () => {
    expect(limitUsed(card('-790.00'))).toBeNull()
  })
})

describe('debtTotals', () => {
  it('adds up loans and cards, and what of the loans is paid off', () => {
    const debts = [
      debt({ startAmount: '15000.00', repaid: '5160.00', left: '9840.00' }),
      debt({ startAmount: '6000.00', repaid: '2400.00', left: '3600.00' }),
    ]

    expect(debtTotals(debts, [card('-790.00')])).toEqual({
      owed: '14230.00',
      paidOff: '7560.00',
      percent: 36,
    })
  })

  it('leaves out money owed to you', () => {
    const lent = debt({ direction: 'OWED_TO_ME', startAmount: '600.00', left: '450.00' })

    expect(debtTotals([lent], [])).toEqual({ owed: '0.00', paidOff: '0.00', percent: 0 })
  })
})

describe('nextDueDate', () => {
  it('is later this month if the day has not passed', () => {
    expect(nextDueDate(15, '2026-12-10')).toBe('2026-12-15')
  })

  it('counts today', () => {
    expect(nextDueDate(15, '2026-12-15')).toBe('2026-12-15')
  })

  it('moves to next month, and next year after December', () => {
    expect(nextDueDate(1, '2026-11-20')).toBe('2026-12-01')
    expect(nextDueDate(15, '2026-12-30')).toBe('2027-01-15')
  })

  it('falls on the last day of a short month', () => {
    expect(nextDueDate(31, '2027-02-10')).toBe('2027-02-28')
    expect(nextDueDate(31, '2026-03-31')).toBe('2026-03-31')
    expect(nextDueDate(30, '2027-01-31')).toBe('2027-02-28')
  })
})

describe('ordinal', () => {
  it.each([
    [1, '1st'],
    [2, '2nd'],
    [3, '3rd'],
    [4, '4th'],
    [11, '11th'],
    [12, '12th'],
    [13, '13th'],
    [21, '21st'],
    [22, '22nd'],
    [31, '31st'],
  ])('%i → %s', (n, text) => {
    expect(ordinal(n)).toBe(text)
  })
})

describe('sortLoans', () => {
  const names = (list: Debt[]) => list.map((d) => d.name)

  it('puts the highest interest rate first', () => {
    const loans = [
      debt({ name: 'Car', interestRate: '6.90' }),
      debt({ name: 'Card loan', interestRate: '19.99' }),
      debt({ name: 'Student', interestRate: '4.50' }),
    ]

    expect(names(sortLoans(loans, '2026-12-30'))).toEqual(['Card loan', 'Car', 'Student'])
  })

  it('puts loans with no rate after ones with a rate, even 0%', () => {
    const loans = [debt({ name: 'Family' }), debt({ name: 'Interest-free', interestRate: '0.00' })]

    expect(names(sortLoans(loans, '2026-12-30'))).toEqual(['Interest-free', 'Family'])
  })

  it('breaks ties by the soonest next payment', () => {
    const loans = [
      debt({ name: 'Mid-month', dueDay: 15 }),
      debt({ name: 'No due day' }),
      debt({ name: 'Start of month', dueDay: 1 }),
    ]

    // On Dec 30, the 1st (Jan 1) comes before the 15th (Jan 15)
    expect(names(sortLoans(loans, '2026-12-30'))).toEqual([
      'Start of month',
      'Mid-month',
      'No due day',
    ])
  })

  it('falls back to the name', () => {
    const loans = [debt({ name: 'Loan B' }), debt({ name: 'Loan A' })]

    expect(names(sortLoans(loans, '2026-12-30'))).toEqual(['Loan A', 'Loan B'])
  })

  it("doesn't change the list it's given", () => {
    const loans = [debt({ name: 'B' }), debt({ name: 'A' })]
    sortLoans(loans, '2026-12-30')

    expect(names(loans)).toEqual(['B', 'A'])
  })
})

describe('monthsBetween', () => {
  it('counts whole months', () => {
    expect(monthsBetween('2026-01-15', '2026-03-14')).toBe(1)
    expect(monthsBetween('2026-01-15', '2026-03-15')).toBe(2)
    expect(monthsBetween('2025-11-01', '2027-01-01')).toBe(14)
  })

  it('is 0 within the first month, never negative', () => {
    expect(monthsBetween('2026-12-01', '2026-12-30')).toBe(0)
    expect(monthsBetween('2026-12-30', '2026-12-01')).toBe(0)
  })
})

describe('overHowLong', () => {
  it.each([
    ['2026-12-01', '2026-12-30', 'in under a month'],
    ['2026-11-01', '2026-12-01', 'over 1 month'],
    ['2025-10-01', '2026-12-30', 'over 14 months'],
  ])('%s → %s is "%s"', (from, to, text) => {
    expect(overHowLong(from, to)).toBe(text)
  })
})

import { describe, it, expect } from 'vitest'
import {
  accountGroups,
  buckets,
  leftToSpend,
  cardOrder,
  netWorth,
  spendingTrend,
  spendShares,
  payTimeline,
  budgetVsActual,
  compareCategories,
} from './overview'
import type { Account, BudgetLine, MonthIncome } from './types'

const account = (
  name: string,
  type: Account['type'],
  currentBalance: string,
  archived = false,
): Account => ({
  id: name,
  name,
  type,
  openingBalance: '0.00',
  openingDate: '2026-10-01',
  currentBalance,
  archivedAt: archived ? '2026-11-01T00:00:00Z' : null,
  updatedAt: '2026-11-01T00:00:00Z',
})

const accounts = [
  account('Chequing', 'CHEQUING', '5299.52'),
  account('Savings', 'SAVINGS', '4183.00'),
  account('Visa', 'CREDIT_CARD', '-628.27'),
  account('Wallet', 'CASH', '60.00'),
  account('Old', 'SAVINGS', '9999.00', true),
]

const line = (group: BudgetLine['group'], budget: string | null, spent: string): BudgetLine => ({
  id: `${group}-${budget}-${spent}`,
  name: group,
  emoji: null,
  group,
  archived: false,
  budget,
  spent,
})

describe('accounts', () => {
  it('works out net worth from active accounts, with cards owed taken off', () => {
    expect(netWorth(accounts)).toBe('8914.25')
  })

  it('subtotals each account type in order, skipping empty and archived ones', () => {
    expect(accountGroups(accounts)).toEqual([
      { type: 'CHEQUING', label: 'Chequing', total: '5299.52' },
      { type: 'SAVINGS', label: 'Savings', total: '4183.00' },
      { type: 'CREDIT_CARD', label: 'Credit cards', total: '-628.27' },
      { type: 'CASH', label: 'Cash', total: '60.00' },
    ])
  })

  it('flips through everyday accounts by balance, then cards, skipping archived ones', () => {
    expect(cardOrder(accounts).map((a) => a.name)).toEqual([
      'Chequing',
      'Savings',
      'Wallet',
      'Visa',
    ])
  })

  it('works with only cards, or no accounts at all', () => {
    expect(cardOrder([account('Visa', 'CREDIT_CARD', '-50.00')]).map((a) => a.name)).toEqual([
      'Visa',
    ])
    expect(cardOrder([])).toEqual([])
  })
})

describe('buckets', () => {
  it('compares spending with budgets for each share, exactly', () => {
    const lines = [
      line('NEEDS', '1500.00', '1412.30'),
      line('WANTS', '400.00', '465.30'),
      line('SAVINGS', '200.00', '100.00'),
      line('DEBT', '100.00', '60.00'),
      line('INVESTMENTS', null, '0.10'),
    ]
    expect(buckets(lines)).toEqual([
      { id: 'needs', label: 'Needs', spent: '1412.30', budgeted: '1500.00', used: 94, over: false },
      { id: 'wants', label: 'Wants', spent: '465.30', budgeted: '400.00', used: 116, over: true },
      {
        id: 'savings',
        label: 'Savings & debt',
        spent: '160.10',
        budgeted: '300.00',
        used: 53,
        over: false,
      },
    ])
  })

  it('has no percentage without a budget', () => {
    expect(buckets([line('WANTS', null, '20.00')])[1]).toMatchObject({ used: null, over: false })
  })
})

describe('leftToSpend', () => {
  const income = (received: string): MonthIncome => ({ expected: '2400.00', received, paydays: [] })

  it('splits what is left into money still in budgets and money not yet budgeted', () => {
    const lines = [line('NEEDS', '1500.00', '1412.30'), line('WANTS', '400.00', '465.30')]
    // received 2650 − spent 1877.60 = 772.40 left; budgets have 22.40 left (1900 − 1877.60)
    expect(leftToSpend(income('2650.00'), lines)).toEqual({
      spent: '1877.60',
      left: '772.40',
      inBudgets: '22.40',
      unallocated: '750.00',
    })
  })

  it('goes negative when more was spent than received, with nothing left to split', () => {
    expect(leftToSpend(income('100.00'), [line('NEEDS', '500.00', '300.00')])).toEqual({
      spent: '300.00',
      left: '-200.00',
      inBudgets: '0.00',
      unallocated: '0.00',
    })
  })
})

describe('spendingTrend', () => {
  it('averages the months and compares the latest with the months before', () => {
    const months = ['2000.00', '2000.00', '2000.00', '2000.00', '2000.00', '1840.00'].map(
      (spent) => ({ spent }),
    )
    expect(spendingTrend(months)).toEqual({ average: '1973.33', change: -8 })
  })

  it('has no change to report without earlier spending', () => {
    expect(spendingTrend([{ spent: '0.00' }, { spent: '50.00' }])).toEqual({
      average: '25.00',
      change: null,
    })
  })
})

describe('spendShares', () => {
  it('gives whole percents that add up to 100', () => {
    const shares = spendShares(
      buckets([line('NEEDS', null, '1'), line('WANTS', null, '1'), line('SAVINGS', null, '1')]),
    )
    expect(shares.map((s) => s.percent)).toEqual([34, 33, 33])
  })

  it('gives the rounding to the biggest leftover', () => {
    // 5, 3 and 1 of 9 are 55.6%, 33.3% and 11.1%
    const shares = spendShares(
      buckets([line('NEEDS', null, '5'), line('WANTS', null, '3'), line('SAVINGS', null, '1')]),
    )
    expect(shares.map((s) => s.percent)).toEqual([56, 33, 11])
  })

  it('is all zero when nothing is spent', () => {
    expect(spendShares(buckets([])).map((s) => s.percent)).toEqual([0, 0, 0])
  })
})

describe('payTimeline', () => {
  const income = (received: string, expected = '4000.00') => ({
    expected,
    received,
    paydays: [
      { date: '2026-12-05', amount: '2000.00', source: 'Job' },
      { date: '2026-12-19', amount: '1500.00', source: 'Job' },
      { date: '2026-12-19', amount: '500.00', source: 'Side gig' },
    ],
  })

  it('marks paydays passed up to today and finds the next one', () => {
    const t = payTimeline(income('2300.00'), '2026-12', '2026-12-12')
    expect(t.days).toBe(31)
    expect(t.upTo).toBe(12)
    expect(t.paydays).toEqual([
      { day: 5, amount: '2000.00', passed: true },
      // Two sources on the same day share one dot
      { day: 19, amount: '2000.00', passed: false },
    ])
    expect(t.next).toEqual({ day: 19, amount: '2000.00' })
    expect(t.status).toEqual({ text: '$1,700 still expected', tone: 'neutral' })
  })

  it('calls a finished month short, or good when it reached what was expected', () => {
    expect(payTimeline(income('2300.00'), '2026-12', '2027-01-03').status).toEqual({
      text: '$1,700 short',
      tone: 'short',
    })
    expect(payTimeline(income('4250.00'), '2026-12', '2027-01-03').status).toEqual({
      text: '+$250 more than expected',
      tone: 'good',
    })
    expect(payTimeline(income('4000.00'), '2026-12', '2026-12-20').status?.text).toBe(
      'All expected pay received',
    )
  })

  it('treats a future month as nothing passed yet, and has no status without pay set up', () => {
    const future = payTimeline(income('0.00'), '2026-12', '2026-11-20')
    expect(future.upTo).toBe(0)
    expect(future.next?.day).toBe(5)
    const none = payTimeline(
      { expected: '0.00', received: '0.00', paydays: [] },
      '2026-12',
      '2026-12-12',
    )
    expect(none.status).toBeNull()
    expect(none.paydays).toEqual([])
  })
})

describe('budgetVsActual', () => {
  it('puts income first, then each share against its budget', () => {
    const rows = budgetVsActual({ expected: '2400', received: '2650.5', paydays: [] }, [
      line('NEEDS', '1000.00', '900.00'),
      line('WANTS', '300.00', '450.00'),
    ])
    expect(rows.map((r) => [r.label, r.budget, r.actual, r.over])).toEqual([
      ['Income', '2400.00', '2650.50', false],
      ['Needs', '1000.00', '900.00', false],
      ['Wants', '300.00', '450.00', true],
      ['Savings & debt', '0.00', '0.00', false],
    ])
  })
})

describe('compareCategories', () => {
  const cat = (id: string, group: BudgetLine['group'], spent: string): BudgetLine => ({
    id,
    name: id,
    emoji: null,
    group,
    archived: false,
    budget: null,
    spent,
  })
  const now = [
    cat('Rent', 'NEEDS', '1100.00'),
    cat('Groceries', 'NEEDS', '412.00'),
    cat('Eating out', 'WANTS', '186.00'),
    cat('Savings', 'SAVINGS', '150.00'),
    cat('Unused', 'WANTS', '0.00'),
  ]
  const last = [
    cat('Rent', 'NEEDS', '1100.00'),
    cat('Groceries', 'NEEDS', '356.00'),
    cat('Eating out', 'WANTS', '240.00'),
    cat('Gifts', 'WANTS', '60.00'),
    cat('Unused', 'WANTS', '0.00'),
  ]

  it('lists the biggest categories this month with last month beside them', () => {
    expect(compareCategories(now, last).map((r) => [r.name, r.now, r.last, r.change])).toEqual([
      ['Rent', '1100.00', '1100.00', '0.00'],
      ['Groceries', '412.00', '356.00', '56.00'],
      ['Eating out', '186.00', '240.00', '-54.00'],
      ['Savings', '150.00', '0.00', '150.00'],
      // Spent on last month only, so it still shows (at $0 this month)
      ['Gifts', '0.00', '60.00', '-60.00'],
    ])
  })

  it('keeps to one share and to the limit', () => {
    expect(compareCategories(now, last, 'wants').map((r) => r.name)).toEqual([
      'Eating out',
      'Gifts',
    ])
    expect(compareCategories(now, last, 'all', 2).map((r) => r.name)).toEqual(['Rent', 'Groceries'])
  })

  it('is empty when nothing was spent in either month', () => {
    expect(compareCategories([cat('Unused', 'WANTS', '0.00')], [])).toEqual([])
  })
})

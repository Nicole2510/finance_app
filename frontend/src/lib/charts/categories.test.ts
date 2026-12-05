import { describe, it, expect } from 'vitest'
import {
  categoriesIn,
  categoryTrendsOption,
  firstMonthWithSpending,
  freeColor,
  LINE_COLORS,
  type HistoryCategory,
} from './categories'

const category = (
  name: string,
  group: HistoryCategory['group'],
  spent: string[],
): HistoryCategory => ({ id: name, name, emoji: null, group, spent })

const categories = [
  category('Rent', 'NEEDS', ['0.00', '1100.00', '1100.00']),
  category('Card payment', 'DEBT', ['0.00', '120.00', '90.00']),
  category('Eating out', 'WANTS', ['0.00', '0.00', '60.50']),
  category('Groceries', 'NEEDS', ['0.00', '40.00', '35.00']),
  category('Index fund', 'INVESTMENTS', ['0.00', '0.00', '20.00']),
]

describe('categoriesIn', () => {
  it('keeps only the tab’s categories, in the order given', () => {
    expect(categoriesIn(categories, 'needs').map((c) => c.name)).toEqual(['Rent', 'Groceries'])
    expect(categoriesIn(categories, 'wants').map((c) => c.name)).toEqual(['Eating out'])
  })

  it('puts savings, debt and investments on one tab', () => {
    expect(categoriesIn(categories, 'savings').map((c) => c.name)).toEqual([
      'Card payment',
      'Index fund',
    ])
  })
})

describe('freeColor', () => {
  it('gives the first colour not in use', () => {
    expect(freeColor([])).toBe(LINE_COLORS[0])
    expect(freeColor([LINE_COLORS[0], LINE_COLORS[2]])).toBe(LINE_COLORS[1])
  })
})

describe('firstMonthWithSpending', () => {
  it('skips the empty months at the start', () => {
    expect(firstMonthWithSpending(categories, 3)).toBe(1)
  })

  it('keeps just the last month when nothing was spent', () => {
    expect(firstMonthWithSpending([], 3)).toBe(2)
  })
})

type Series = { name: string; data: number[]; lineStyle: { color: string } }

describe('categoryTrendsOption', () => {
  const option = categoryTrendsOption(
    ['2026-10', '2026-11'],
    [
      { name: 'Rent', emoji: '🏠', color: LINE_COLORS[0], spent: ['1100.00', '1150.00'] },
      { name: 'Groceries', emoji: null, color: LINE_COLORS[1], spent: ['40.00', '35.50'] },
    ],
  )

  it('labels the months', () => {
    expect((option.xAxis as { data: string[] }).data).toEqual(['Oct', 'Nov'])
  })

  it('draws one line per category, in its own colour', () => {
    const series = option.series as Series[]
    expect(series.map((s) => s.name)).toEqual(['🏠 Rent', 'Groceries'])
    expect(series.map((s) => s.data)).toEqual([
      [1100, 1150],
      [40, 35.5],
    ])
    expect(series.map((s) => s.lineStyle.color)).toEqual([LINE_COLORS[0], LINE_COLORS[1]])
  })

  it('draws nothing when no lines are shown', () => {
    expect(categoryTrendsOption(['2026-10', '2026-11'], []).series).toEqual([])
  })

  it('shows each category as a dot when there is only one month', () => {
    const one = categoryTrendsOption(
      ['2026-11'],
      [
        { name: 'Rent', emoji: '🏠', color: LINE_COLORS[0], spent: ['1150.00'] },
        { name: 'Groceries', emoji: null, color: LINE_COLORS[1], spent: ['35.50'] },
      ],
    )
    const series = one.series as (Series & { showSymbol: boolean })[]
    expect(series.map((s) => [s.data, s.showSymbol])).toEqual([
      [[1150], true],
      [[35.5], true],
    ])
    expect((one.tooltip as { trigger: string }).trigger).toBe('item')
  })
})

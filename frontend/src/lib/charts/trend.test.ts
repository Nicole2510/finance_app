import { describe, it, expect } from 'vitest'
import { fromFirstSpending, spendingOnly, spendingOverTimeOption } from './trend'

describe('spendingOnly', () => {
  it('counts needs, wants and debt repayments, but not savings or investments', () => {
    const [month] = spendingOnly([
      {
        month: '2026-11',
        spent: '1371.35',
        needs: '1000.30',
        wants: '45.50',
        savings: '325.55', // includes the 50.10 debt below
        debt: '50.10',
      },
    ])
    expect(month).toEqual({ month: '2026-11', spent: '1095.90' })
  })
})

type Series = {
  data: number[]
  showSymbol?: boolean
  markPoint?: { z?: number; data: { coord: [number, number] }[] }
  markLine?: { z?: number; data: { coord: [number, number] }[][] }
}
type Axis = { data: string[] }

const months = [
  { month: '2026-04', spent: '0.00' },
  { month: '2026-05', spent: '0.00' },
  { month: '2026-06', spent: '1680.00' },
  { month: '2026-07', spent: '2780.50' },
  { month: '2026-08', spent: '0.00' },
  { month: '2026-09', spent: '2150.00' },
]

describe('fromFirstSpending', () => {
  it('drops the empty months before the first spending, but keeps later empty ones', () => {
    expect(fromFirstSpending(months).map((m) => m.month)).toEqual([
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
    ])
  })

  it('keeps just the last month when nothing was ever spent', () => {
    expect(fromFirstSpending(months.slice(0, 2)).map((m) => m.month)).toEqual(['2026-05'])
  })
})

describe('spendingOverTimeOption', () => {
  it('draws a point per month, labelled by month', () => {
    const option = spendingOverTimeOption(months.slice(2))
    expect((option.xAxis as Axis).data).toEqual(['Jun', 'Jul', 'Aug', 'Sep'])
    expect((option.series as Series[])[0].data).toEqual([1680, 2780.5, 0, 2150])
  })

  it('marks the highest month', () => {
    const [line] = spendingOverTimeOption(months.slice(2)).series as Series[]
    expect(line.markPoint?.data).toEqual([{ coord: [1, 2780.5] }])
    expect(line.markLine).toBeDefined()
  })

  it('draws the dotted line behind the highest dot', () => {
    const [line] = spendingOverTimeOption(months.slice(2)).series as Series[]
    expect(line.markLine!.z!).toBeLessThan(line.markPoint!.z!)
  })

  it('shows one month as a dot with a dotted line down to $0, amount on hover', () => {
    const option = spendingOverTimeOption(months.slice(2, 3))
    const [single] = option.series as Series[]
    expect(single.showSymbol).toBe(true)
    expect(single.markLine?.data).toEqual([[{ coord: [0, 1680] }, { coord: [0, 0] }]])
    expect((option.tooltip as { trigger: string }).trigger).toBe('item')
  })

  it('draws no dotted line for a single month with nothing spent', () => {
    const [empty] = spendingOverTimeOption(months.slice(0, 1)).series as Series[]
    expect(empty.markLine).toBeUndefined()
  })

  it('marks nothing with one month or no spending', () => {
    const [single] = spendingOverTimeOption(months.slice(2, 3)).series as Series[]
    const [empty] = spendingOverTimeOption(months.slice(0, 2)).series as Series[]
    expect(single.markPoint).toBeUndefined()
    expect(empty.markPoint).toBeUndefined()
  })
})

import { describe, it, expect } from 'vitest'
import { spendingOption } from './spending'

type Series = { name: string; data: (number | null)[] }
type Axis = { data: string[] }

const months = [
  { month: '2026-10', spent: '2185.50' },
  { month: '2026-11', spent: '2037.60' },
]

describe('spendingOption', () => {
  it('draws a spending bar for each month, labelled by month', () => {
    const option = spendingOption(months, '2400.00')
    const [spent] = option.series as Series[]

    expect((option.xAxis as Axis).data).toEqual(['Oct', 'Nov'])
    expect(spent).toMatchObject({ name: 'Spent', data: [2185.5, 2037.6] })
  })

  it("shows the budget beside this month's bar only", () => {
    const [, budget] = spendingOption(months, '2400.00').series as Series[]

    expect(budget).toMatchObject({ name: 'Budget', data: [null, 2400] })
  })

  it('has no budget bar when nothing is budgeted', () => {
    const [, budget] = spendingOption(months, '0.00').series as Series[]

    expect(budget.data).toEqual([null, null])
  })
})

import { describe, it, expect } from 'vitest'
import { monthlySpendingOption } from './monthly'

type Series = { name: string; stack: string; data: number[] }
type Axis = { data: string[] }

const months = [
  { month: '2026-10', needs: '1400.00', wants: '500.25', savings: '200.00' },
  { month: '2026-11', needs: '1350.00', wants: '0.00', savings: '150.50' },
]

describe('monthlySpendingOption', () => {
  it('labels a bar per month', () => {
    expect((monthlySpendingOption(months).xAxis as Axis).data).toEqual(['Oct', 'Nov'])
  })

  it('stacks needs, wants, then savings & debt', () => {
    const series = monthlySpendingOption(months).series as Series[]

    expect(series.map((s) => s.name)).toEqual(['Needs', 'Wants', 'Savings & debt'])
    expect(series.every((s) => s.stack === 'spent')).toBe(true)
    expect(series.map((s) => s.data)).toEqual([
      [1400, 1350],
      [500.25, 0],
      [200, 150.5],
    ])
  })
})

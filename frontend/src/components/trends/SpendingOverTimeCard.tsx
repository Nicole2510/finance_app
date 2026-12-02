import { useMemo } from 'react'
import EChart from '../charts/EChart'
import { fromFirstSpending, spendingOverTimeOption } from '../../lib/charts/trend'
import { spendingTrend } from '../../lib/overview'

type Month = { month: string; spent: string }

// Spending per month for up to the last 12 months, as a smooth line with the
// highest month marked, and the monthly average above it
function SpendingOverTimeCard({ months }: { months: Month[] }) {
  // Worked out once per set of months, so the chart only redraws when they change
  const shown = useMemo(() => fromFirstSpending(months), [months])
  const hasSpending = shown.some((m) => Number(m.spent) > 0)
  const { average } = spendingTrend(shown)
  const option = useMemo(() => spendingOverTimeOption(shown), [shown])

  return (
    <section className="flex flex-col gap-3 rounded-[22px] bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-medium">Spending over time</h2>
        <span className="text-sm text-muted-foreground">
          {shown.length === 1 ? 'This month' : `Last ${shown.length} months`}
        </span>
      </div>

      {hasSpending ? (
        <>
          <p className="text-sm text-muted-foreground">
            <span className="mr-1.5 text-[26px] font-semibold tracking-[-0.02em] text-foreground tabular-nums">
              ${Math.round(Number(average)).toLocaleString('en-CA')}
            </span>
            average a month
          </p>
          <EChart
            option={option}
            label={`Spending per month: ${shown.map((m) => `${m.month} $${Math.round(Number(m.spent))}`).join(', ')}`}
            className="h-[300px]"
          />
        </>
      ) : (
        <p className="grid min-h-[260px] place-items-center text-sm text-muted-foreground">
          No spending yet. Your months will show here as you add expenses.
        </p>
      )}
    </section>
  )
}

export default SpendingOverTimeCard

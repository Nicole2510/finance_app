import { useMemo } from 'react'
import EChart from '../charts/EChart'
import { monthlySpendingOption, type MonthSplit } from '../../lib/charts/monthly'

// The last 6 months of spending, each bar split into Needs, Wants and Savings & debt
function MonthlySpendingCard({ months }: { months: MonthSplit[] }) {
  const option = useMemo(() => monthlySpendingOption(months), [months])

  return (
    <section className="flex flex-col gap-4 rounded-[22px] bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-medium">Monthly spending</h2>
        <span className="text-sm text-muted-foreground">Needs · Wants · Savings &amp; debt</span>
      </div>
      <EChart
        option={option}
        label="Spending per month over the last 6 months, split into needs, wants and savings & debt"
        className="h-[200px]"
      />
    </section>
  )
}

export default MonthlySpendingCard

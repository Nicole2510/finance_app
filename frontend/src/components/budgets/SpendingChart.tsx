import { useMemo } from 'react'
import EChart from '../charts/EChart'
import { spendingOption } from '../../lib/charts/spending'

type Props = {
  months: { month: string; spent: string }[] // oldest first; the last is this month
  budget: string // this month's total budget, shown as a grey bar beside its spending
}

const fullMonth = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-CA', { month: 'long' })

// Spending for the last 6 months, with this month's budget beside its bar
function SpendingChart({ months, budget }: Props) {
  const last = months[months.length - 1]?.month
  const hasBudget = Number(budget) > 0

  const option = useMemo(() => spendingOption(months, budget), [months, budget])

  return (
    <section className="flex flex-col rounded-[20px] border border-border bg-card p-7 max-sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Spending overview</h2>
        <span className="text-sm text-muted-foreground">Last 6 months</span>
      </div>
      <div className="mt-3 flex gap-5 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-primary" aria-hidden /> Spent
        </span>
        {hasBudget && last && (
          <span className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-[#cfcbd8]" aria-hidden /> {fullMonth(last)}{' '}
            budget
          </span>
        )}
      </div>

      <EChart
        option={option}
        label={`Spending for the last ${months.length} months${hasBudget ? `, with ${fullMonth(last!)}'s budget` : ''}`}
        className="mt-4 min-h-[220px] flex-1"
      />
    </section>
  )
}

export default SpendingChart

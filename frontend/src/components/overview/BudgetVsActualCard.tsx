import { cn } from '@/lib/utils'
import { formatMoney } from '../../lib/money'
import { budgetVsActual } from '../../lib/overview'
import type { BudgetLine, MonthIncome } from '../../lib/types'

// The actual bar's colour: green for income, red when over budget
function actualColor(id: string, over: boolean) {
  if (id === 'income') return 'bg-[#2f8a5b]'
  return over ? 'bg-destructive' : 'bg-primary'
}

// Two bars per row (grey for the budget, coloured for what happened), all on
// one scale so the rows can be compared
function BudgetVsActualCard({ income, lines }: { income: MonthIncome; lines: BudgetLine[] }) {
  const rows = budgetVsActual(income, lines)
  const largest = Math.max(1, ...rows.flatMap((r) => [Number(r.budget), Number(r.actual)]))
  const width = (amount: string) => `${(Number(amount) / largest) * 100}%`

  return (
    <section className="flex flex-col gap-3.5 rounded-[22px] bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium">Budget vs actual</h2>
        <span className="flex gap-3.5 text-[13px] text-muted-foreground" aria-hidden>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-[#d9d4e6]" />
            Budget
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-primary" />
            Actual
          </span>
        </span>
      </div>
      <dl className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-x-3.5 gap-y-[18px] text-[15px]">
        {rows.map((r) => (
          <div key={r.id} className="contents">
            <dt>{r.label}</dt>
            <dd
              className="flex flex-col gap-1"
              title={`${formatMoney(r.actual)} of ${formatMoney(r.budget)}`}
            >
              <span className="sr-only">
                {r.id === 'income' ? 'Received' : 'Spent'} {formatMoney(r.actual)},{' '}
                {r.id === 'income' ? 'expected' : 'budgeted'} {formatMoney(r.budget)}
              </span>
              <span
                className="h-2.5 rounded-full bg-[#d9d4e6]"
                style={{ width: width(r.budget) }}
                aria-hidden
              />
              <span
                className={cn('h-2.5 rounded-full', actualColor(r.id, r.over))}
                style={{ width: width(r.actual) }}
                aria-hidden
              />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default BudgetVsActualCard

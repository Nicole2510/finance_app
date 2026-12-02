import { Link } from 'react-router'
import { ChevronRight } from 'lucide-react'
import { sumAmounts } from '../../lib/money'
import { buckets } from '../../lib/overview'
import { shareColors } from '../../lib/charts/theme'
import type { BudgetLine } from '../../lib/types'

const BAR_HEIGHT = 100 // px for the tallest column

// Whole dollars for the big headline number: "$2,038"
const wholeDollars = (amount: string) =>
  Math.round(Number(amount)).toLocaleString('en-CA', { maximumFractionDigits: 0 })

// This month's spending, as a column per share: filled up to what's spent,
// with the rest of its budget hatched, and a red badge when over
function SpendingPlanCard({ lines, month }: { lines: BudgetLine[]; month: string }) {
  const shares = buckets(lines)
  const spent = sumAmounts(lines.map((l) => l.spent))
  const tallest = Math.max(1, ...shares.map((s) => Math.max(Number(s.spent), Number(s.budgeted))))
  const px = (amount: string) => Math.round((Number(amount) / tallest) * BAR_HEIGHT)

  return (
    <section className="flex flex-col gap-3.5 rounded-[22px] bg-card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">Spending plan</h2>
        <Link
          to={`/budgets?month=${month}`}
          className="inline-flex items-center gap-1 rounded-full border border-border px-3.5 py-2 text-sm text-foreground no-underline hover:bg-muted"
        >
          Budgets <ChevronRight size={14} aria-hidden />
        </Link>
      </div>

      <div className="flex flex-1 flex-col rounded-[18px] bg-sidebar px-[18px] pt-[18px]">
        <div className="flex items-center gap-3.5">
          <span className="text-[40px] font-semibold tracking-[-0.03em] tabular-nums">
            <span className="text-[#b9b4c9]">$</span>
            {wholeDollars(spent)}
          </span>
          <span className="text-sm leading-tight text-muted-foreground">
            Spent
            <br />
            this month
          </span>
        </div>

        <div className="mt-[18px] grid min-h-[150px] flex-1 grid-cols-3">
          {shares.map((s) => {
            const fill = px(s.spent)
            const budget = px(s.budgeted)
            return (
              <div
                key={s.id}
                className="flex flex-col justify-between gap-6 border-l border-[#e3ddf5]"
              >
                <div className="pl-2.5">
                  <p className="font-semibold tabular-nums">${wholeDollars(s.spent)}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {s.label}
                    {s.used !== null && ` · ${s.used}%`}
                  </p>
                </div>
                {/* Budget left = hatched; spent = filled from the bottom */}
                <div
                  className="relative rounded-t-[14px] bg-[repeating-linear-gradient(135deg,#ebe5fa_0_6px,#f7f5fc_6px_12px)]"
                  style={{ height: Math.max(budget, fill, Number(s.spent) > 0 ? 6 : 0) }}
                >
                  <div
                    className="absolute inset-x-0 bottom-0 rounded-t-[14px]"
                    style={{
                      background: shareColors[s.id],
                      height: Math.max(fill, Number(s.spent) > 0 ? 6 : 0),
                    }}
                  />
                  {s.over && s.used !== null && (
                    <span className="absolute -top-[17px] left-1/2 grid h-[34px] min-w-[34px] -translate-x-1/2 place-items-center rounded-full px-1.5 whitespace-nowrap border-[3px] border-sidebar bg-destructive text-[10px] font-semibold text-white">
                      +{s.used - 100}%
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}

export default SpendingPlanCard

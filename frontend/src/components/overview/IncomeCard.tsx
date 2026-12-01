import { Link } from 'react-router'
import { currentMonth, today } from '../../lib/dates'
import { incomeByDay } from '../../lib/overview'
import { sparkPath, sparkPoints } from '../../lib/charts/spark'
import type { MonthIncome } from '../../lib/types'

const W = 200
const H = 110

const whole = (amount: number) => `$${Math.round(amount).toLocaleString('en-CA')}`

// How received compares with expected, in a few words
function compared(income: MonthIncome) {
  const received = Number(income.received)
  const expected = Number(income.expected)
  const gap = Math.round((received - expected) * 100) / 100
  if (gap > 0)
    return {
      text: `+${whole(gap)} vs ${whole(expected)} expected`,
      className: 'text-[#2f8a5b]',
    }
  if (gap < 0) return { text: `of ${whole(expected)} expected`, className: 'text-muted-foreground' }
  return { text: 'Matches what was expected', className: 'text-muted-foreground' }
}

// Money received this month against what the pay schedules expect, with a
// line of expected pay building up through the month
function IncomeCard({ income, month }: { income: MonthIncome; month: string }) {
  const noPay = Number(income.expected) === 0
  const days = incomeByDay(income.paydays, month)
  const points = sparkPoints(days, W, H)
  // The dot sits on today in the current month, else on the month's last day
  const dot =
    month === currentMonth() ? points[Number(today().slice(8)) - 1] : points[points.length - 1]
  const status = compared(income)

  return (
    <section className="flex min-h-[190px] flex-col gap-2.5 overflow-hidden rounded-[22px] bg-card p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-medium">Income</h2>
        <span className="text-sm text-muted-foreground">This month</span>
      </div>
      <div className="flex flex-1 items-end justify-between gap-3">
        <div>
          <p className="text-[34px] font-semibold tracking-[-0.02em] tabular-nums">
            {whole(Number(income.received))}
          </p>
          {noPay ? (
            <p className="mt-1.5 text-sm text-muted-foreground">
              Received ·{' '}
              <Link
                to="/categories?open=sources"
                className="font-medium text-primary underline-offset-3 hover:underline"
              >
                Set up pay
              </Link>
            </p>
          ) : (
            <p className={`mt-1.5 text-sm font-medium tabular-nums ${status.className}`}>
              {status.text}
            </p>
          )}
        </div>
        {!noPay && (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            aria-hidden
            className="h-auto w-[52%] max-w-[220px] overflow-visible"
          >
            <line x1={dot.x} x2={dot.x} y1="4" y2={H} stroke="#d9d4e6" strokeDasharray="3 4" />
            <path d={sparkPath(points)} fill="none" stroke="#6d3fd0" strokeWidth="2.5" />
            <circle cx={dot.x} cy={dot.y} r="4.5" fill="#fff" stroke="#6d3fd0" strokeWidth="2.5" />
          </svg>
        )}
      </div>
    </section>
  )
}

export default IncomeCard

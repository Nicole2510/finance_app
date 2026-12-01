import { spendingTrend } from '../../lib/overview'
import { sparkPath, sparkPoints } from '../../lib/charts/spark'

const W = 200
const H = 110

// "down 8%", "up 5%" or "same as before", against the months before this one
function changeText(change: number | null) {
  if (change === null) return null
  if (change === 0) return 'same as before'
  return change < 0 ? `down ${-change}%` : `up ${change}%`
}

// The violet card: average monthly spending over the last 6 months, with a
// line of each month's spending
function SpendingTrendCard({ months }: { months: { month: string; spent: string }[] }) {
  const trend = spendingTrend(months)
  const hasSpending = months.some((m) => Number(m.spent) > 0)
  const points = sparkPoints(
    months.map((m) => Number(m.spent)),
    W,
    H,
  )
  const last = points[points.length - 1]
  const change = changeText(trend.change)

  return (
    <section className="flex min-h-[190px] flex-col gap-2.5 overflow-hidden rounded-[22px] bg-primary p-5 text-white">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-medium">Spending trend</h2>
        <span className="text-sm opacity-85">Last 6 months</span>
      </div>
      <div className="flex flex-1 items-end justify-between gap-3">
        <div>
          <p className="text-[34px] font-semibold tracking-[-0.02em] tabular-nums">
            ${Math.round(Number(trend.average)).toLocaleString('en-CA')}
          </p>
          <p className="mt-1.5 text-sm opacity-90">
            {hasSpending ? `Average a month${change ? ` · ${change}` : ''}` : 'No spending yet'}
          </p>
        </div>
        {hasSpending && last && (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            aria-hidden
            className="h-auto w-[52%] max-w-[220px] overflow-visible"
          >
            <path
              d={sparkPath(points)}
              fill="none"
              stroke="#fff"
              strokeWidth="2.5"
              strokeLinejoin="round"
              opacity="0.95"
            />
            <circle
              cx={last.x}
              cy={last.y}
              r="4.5"
              fill="#6d3fd0"
              stroke="#fff"
              strokeWidth="2.5"
            />
          </svg>
        )}
      </div>
    </section>
  )
}

export default SpendingTrendCard

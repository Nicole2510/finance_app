import { chartColors } from '../../lib/charts/theme'
import { buckets, spendShares } from '../../lib/overview'
import type { BudgetLine } from '../../lib/types'

const COLOR = { needs: chartColors.violet, wants: chartColors.ink, savings: chartColors.violetSoft }
const R = 44
const RING = 2 * Math.PI * R

// A ring of this month's spending split into Needs, Wants and Savings & debt
function WhereItWentCard({ lines }: { lines: BudgetLine[] }) {
  const shares = spendShares(buckets(lines))
  const empty = shares.every((s) => s.percent === 0)
  // Each slice starts where the one before it ended
  let start = 0
  const slices = shares.map((s) => {
    const slice = { ...s, length: (s.percent / 100) * RING, offset: -start }
    start += slice.length
    return slice
  })

  return (
    <section className="flex min-h-[190px] flex-col gap-3.5 rounded-[22px] bg-card p-5">
      <h2 className="text-lg font-medium">Where it went</h2>
      <div className="flex flex-1 items-center gap-[22px]">
        <svg
          viewBox="0 0 120 120"
          role="img"
          aria-label={
            empty
              ? 'Nothing spent yet'
              : shares.map((s) => `${s.label} ${s.percent} percent`).join(', ')
          }
          className="size-28 flex-none"
        >
          <g fill="none" strokeWidth="20" transform="rotate(-90 60 60)">
            {empty ? (
              <circle cx="60" cy="60" r={R} stroke={chartColors.line} />
            ) : (
              slices.map((s) => (
                <circle
                  key={s.id}
                  cx="60"
                  cy="60"
                  r={R}
                  stroke={COLOR[s.id]}
                  strokeDasharray={`${s.length} ${RING}`}
                  strokeDashoffset={s.offset}
                />
              ))
            )}
          </g>
        </svg>
        <ul className="flex max-w-[280px] flex-1 flex-col gap-2.5 text-[15px]">
          {shares.map((s) => (
            <li key={s.id} className="flex items-center gap-2.5">
              <span
                className="size-2.5 rounded-full"
                style={{ background: COLOR[s.id] }}
                aria-hidden
              />
              <span className="flex-1">{s.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {empty ? '–' : `${s.percent}%`}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default WhereItWentCard

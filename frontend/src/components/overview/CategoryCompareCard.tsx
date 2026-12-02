import { useState } from 'react'
import { useHoverTip } from './useHoverTip'
import { ChevronDown } from 'lucide-react'
import ListPicker from '../ListPicker'
import { currentMonth, shiftMonth } from '../../lib/dates'
import { compareCategories, type CompareGroup } from '../../lib/overview'
import type { BudgetLine } from '../../lib/types'

const GROUPS: { value: CompareGroup; label: string }[] = [
  { value: 'all', label: 'All expenses' },
  { value: 'needs', label: 'Needs' },
  { value: 'wants', label: 'Wants' },
  { value: 'savings', label: 'Savings & debt' },
]

const TICK = '#ffd9a8' // last month's marker

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-CA', { month: 'long' })

const whole = (amount: string) => `$${Math.round(Math.abs(Number(amount))).toLocaleString('en-CA')}`

// "▲ $56" (spent more), "▼ $54" (spent less) or "same"
function Change({ amount }: { amount: string }) {
  const value = Number(amount)
  if (Math.round(value) === 0) return <small className="text-xs opacity-70">same</small>
  return (
    <small className={value > 0 ? 'text-xs text-[#ffc7cf]' : 'text-xs text-[#bdf0d6]'}>
      <span aria-hidden>{value > 0 ? '▲' : '▼'}</span>
      <span className="sr-only">{value > 0 ? 'up' : 'down'}</span> {whole(amount)}
    </small>
  )
}

// The violet card: this month's biggest categories against last month. Each
// bar fills to this month's spending; the peach tick marks where last month
// ended. Hovering (or focusing) either shows its amount.
function CategoryCompareCard({
  month,
  now,
  last,
}: {
  month: string
  now: BudgetLine[]
  last: BudgetLine[]
}) {
  const [group, setGroup] = useState<CompareGroup>('all')
  const { tipProps, tip } = useHoverTip()
  const rows = compareCategories(now, last, group)
  const largest = Math.max(1, ...rows.flatMap((r) => [Number(r.now), Number(r.last)]))
  const pct = (amount: string) => `${(Number(amount) / largest) * 100}%`
  const thisMonth = monthName(month)
  const lastMonth = monthName(shiftMonth(month, -1))
  const soFar = month === currentMonth()
  // With nothing spent last month (e.g. your first month) there's nothing to mark
  const hasLast = rows.some((r) => Number(r.last) > 0)

  return (
    <section className="relative flex min-h-[190px] flex-col gap-3.5 rounded-[22px] bg-primary p-5 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium">Top 5 expenses</h2>
        <ListPicker
          title="Compare"
          value={group}
          options={GROUPS}
          onChange={setGroup}
          compact
          trigger={
            <button
              type="button"
              aria-label={`Compare: ${GROUPS.find((g) => g.value === group)!.label}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[10px] border-none bg-white/15 py-1.5 pr-2 pl-3 text-[13px] font-medium text-white hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
            >
              {GROUPS.find((g) => g.value === group)!.label}
              <ChevronDown size={14} aria-hidden />
            </button>
          }
        />
      </div>

      {rows.length === 0 ? (
        <p className="flex flex-1 items-center text-sm opacity-90">
          Nothing spent in {thisMonth} or {lastMonth} to compare yet.
        </p>
      ) : (
        <ul className="flex flex-1 flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  {r.emoji && <span aria-hidden>{r.emoji}</span>}
                  <span className="truncate font-medium">{r.name}</span>
                </span>
                <span className="flex flex-none items-baseline gap-2 font-semibold tabular-nums">
                  {hasLast && <Change amount={r.change} />}
                  {whole(r.now)}
                </span>
              </div>
              {/* The track: this month fills it, last month is the tick */}
              <div className="relative h-2.5 rounded-full bg-white/15">
                <span
                  {...tipProps(`${r.name} · ${thisMonth}`, r.now, '#ffffff')}
                  className="absolute inset-y-0 left-0 cursor-pointer rounded-full bg-white outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                  style={{ width: pct(r.now) }}
                />
                {/* A wider invisible target around the thin tick */}
                {hasLast && (
                  <span
                    {...tipProps(`${r.name} · ${lastMonth}`, r.last, TICK)}
                    className="group absolute -inset-y-2 z-1 w-4 -translate-x-2 cursor-pointer outline-none"
                    style={{ left: pct(r.last) }}
                  >
                    <span
                      className="absolute inset-y-1 left-1/2 w-[3px] -translate-x-1/2 rounded-sm group-hover:w-[5px] group-focus-visible:w-[5px]"
                      style={{ background: TICK }}
                    />
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-3.5 text-xs opacity-85" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-3 rounded-full bg-white" />
          {thisMonth}
          {soFar && ' so far'}
        </span>
        <span className="flex items-center gap-1.5">
          {hasLast && <span className="h-3 w-[3px] rounded-sm" style={{ background: TICK }} />}
          {hasLast ? lastMonth : `No ${lastMonth} spending to compare`}
        </span>
      </div>
      {tip}
    </section>
  )
}

export default CategoryCompareCard

import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Popover, PopoverTrigger } from '@/components/ui/popover'
import PickerCard from '../PickerCard'
import EChart from '../charts/EChart'
import {
  categoriesIn,
  categoryTrendsOption,
  firstMonthWithSpending,
  freeColor,
  LINE_COLORS,
  MAX_LINES,
  TREND_GROUPS,
  type HistoryCategory,
  type TrendGroup,
} from '../../lib/charts/categories'
import { sumAmounts } from '../../lib/money'

type Props = {
  months: string[] // "2026-01" ... in order
  categories: HistoryCategory[] // biggest total first
}

// A picked category and the colour its line keeps until it's unticked
type Pick = { id: string; color: string }

// One shared empty list, so "nothing hidden" is the same value every render
const NONE: string[] = []

const wholeDollars = (amount: string) => `$${Math.round(Number(amount)).toLocaleString('en-CA')}`

// How each category's spending changed over the months, a line each. Tabs
// choose the group, the dropdown chooses up to 5 categories in it (the top 5
// to start with), and clicking a legend entry hides or shows its line.
function CategoryTrendsCard({ months, categories }: Props) {
  const [tab, setTab] = useState<TrendGroup>('needs')
  // Each tab remembers its own picks and hidden lines. No picks yet = the top 5.
  const [picksByTab, setPicksByTab] = useState<Partial<Record<TrendGroup, Pick[]>>>({})
  const [hiddenByTab, setHiddenByTab] = useState<Partial<Record<TrendGroup, string[]>>>({})

  const inTab = useMemo(() => categoriesIn(categories, tab), [categories, tab])
  const topPicks = useMemo(
    () => inTab.slice(0, MAX_LINES).map((c, i) => ({ id: c.id, color: LINE_COLORS[i] })),
    [inTab],
  )
  const picks = picksByTab[tab] ?? topPicks
  const hidden = hiddenByTab[tab] ?? NONE
  const full = picks.length >= MAX_LINES

  // The chart starts at the first month with any spending, the same on every tab
  const start = useMemo(
    () => firstMonthWithSpending(categories, months.length),
    [categories, months.length],
  )

  // The picked categories, in the tab's order (biggest first), with their colours
  const lines = useMemo(
    () =>
      inTab.flatMap((c) => {
        const pick = picks.find((p) => p.id === c.id)
        return pick ? [{ ...c, color: pick.color, spent: c.spent.slice(start) }] : []
      }),
    [inTab, picks, start],
  )
  // Worked out only when the lines change, so hovering doesn't redraw the chart
  const drawn = useMemo(() => lines.filter((l) => !hidden.includes(l.id)), [lines, hidden])
  const option = useMemo(
    () => categoryTrendsOption(months.slice(start), drawn),
    [months, start, drawn],
  )

  function toggle(id: string) {
    const next = picks.some((p) => p.id === id)
      ? picks.filter((p) => p.id !== id)
      : full
        ? picks
        : [...picks, { id, color: freeColor(picks.map((p) => p.color)) }]
    setPicksByTab({ ...picksByTab, [tab]: next })
    // An unticked category comes back visible if it's ticked again
    setHiddenByTab({ ...hiddenByTab, [tab]: hidden.filter((h) => h !== id) })
  }

  function toggleHidden(id: string) {
    setHiddenByTab({
      ...hiddenByTab,
      [tab]: hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id],
    })
  }

  const tabLabel = TREND_GROUPS.find((t) => t.value === tab)!.label

  return (
    <section className="flex flex-col gap-3 rounded-[22px] bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium">Category trends</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Group" className="flex gap-1 rounded-[12px] bg-muted p-1">
            {TREND_GROUPS.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={t.value === tab}
                onClick={() => setTab(t.value)}
                className={cn(
                  'cursor-pointer rounded-[9px] px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                  t.value === tab
                    ? 'bg-card font-medium text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={inTab.length === 0}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[12px] bg-muted px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                Categories
                <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
              </button>
            </PopoverTrigger>
            <PickerCard align="end" className="w-auto min-w-60">
              <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
                Show up to {MAX_LINES}
              </p>
              {inTab.map((c) => {
                const on = picks.some((p) => p.id === c.id)
                const blocked = !on && full
                return (
                  <label
                    key={c.id}
                    title={blocked ? `${MAX_LINES} shown. Untick one to add this.` : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-xl px-2 py-2 text-sm',
                      blocked
                        ? 'cursor-not-allowed opacity-45'
                        : 'cursor-pointer hover:bg-muted/70 has-focus-visible:bg-muted/70',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={blocked}
                      onChange={() => toggle(c.id)}
                      className="size-4 accent-primary"
                    />
                    <span className="truncate">
                      {c.emoji ? `${c.emoji} ` : ''}
                      {c.name}
                    </span>
                    <span className="ml-auto pl-3 text-muted-foreground tabular-nums">
                      {wholeDollars(sumAmounts(c.spent.slice(start)))}
                    </span>
                  </label>
                )
              })}
            </PickerCard>
          </Popover>
        </div>
      </div>

      {inTab.length === 0 ? (
        <p className="grid min-h-[300px] place-items-center text-sm text-muted-foreground">
          No {tabLabel.toLowerCase()} spending in these months.
        </p>
      ) : lines.length === 0 ? (
        <p className="grid min-h-[300px] place-items-center text-sm text-muted-foreground">
          Tick a category in the dropdown to see its line
        </p>
      ) : (
        <>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {lines.map((l) => {
              const shown = !hidden.includes(l.id)
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    aria-pressed={shown}
                    title={shown ? 'Hide this line' : 'Show this line'}
                    onClick={() => toggleHidden(l.id)}
                    className={cn(
                      '-mx-1 flex cursor-pointer items-center gap-1.5 rounded-lg px-1 py-1 text-sm focus-visible:outline-2 focus-visible:outline-primary',
                      !shown && 'opacity-45',
                    )}
                  >
                    <span
                      aria-hidden
                      className="size-2.5 shrink-0 rounded-full border-[1.5px]"
                      style={{
                        borderColor: shown ? l.color : 'currentColor',
                        background: shown ? l.color : 'transparent',
                      }}
                    />
                    {l.emoji ? `${l.emoji} ` : ''}
                    {l.name}
                  </button>
                </li>
              )
            })}
          </ul>
          <EChart
            option={option}
            label={`Spending per month for ${drawn.map((l) => l.name).join(', ') || 'no categories'}`}
            className="h-[300px]"
          />
        </>
      )}
    </section>
  )
}

export default CategoryTrendsCard

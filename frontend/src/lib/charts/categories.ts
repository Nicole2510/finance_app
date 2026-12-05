import type { ChartOption } from './echarts'
import { shortMonth } from './spending'
import { axisLabel, chartColors, shortMoney, tooltip } from './theme'
import { formatMoney } from '../money'
import type { CategoryGroup } from '../types'

// One category's spending from the history route: an amount per month, in
// the same order as the months
export type HistoryCategory = {
  id: string
  name: string
  emoji: string | null
  group: CategoryGroup
  spent: string[]
}

export type TrendGroup = 'needs' | 'wants' | 'savings'

// The tabs on the Category trends card, and the category groups in each
export const TREND_GROUPS: { value: TrendGroup; label: string; groups: CategoryGroup[] }[] = [
  { value: 'needs', label: 'Needs', groups: ['NEEDS'] },
  { value: 'wants', label: 'Wants', groups: ['WANTS'] },
  { value: 'savings', label: 'Savings & debt', groups: ['SAVINGS', 'DEBT', 'INVESTMENTS'] },
]

// At most this many lines at once, so the chart stays readable
export const MAX_LINES = 5

// One colour per line, far enough apart to tell five lines apart
export const LINE_COLORS = ['#6d3fd0', '#4f8fd6', '#c76f9e', '#e59a62', '#3fa58a']

// The categories on one tab, biggest total first (the order the server sends)
export function categoriesIn(categories: HistoryCategory[], tab: TrendGroup) {
  const groups = TREND_GROUPS.find((t) => t.value === tab)!.groups
  return categories.filter((c) => groups.includes(c.group))
}

// The first colour no picked line is using
export function freeColor(used: string[]) {
  return LINE_COLORS.find((c) => !used.includes(c)) ?? LINE_COLORS[0]
}

// Where the chart starts: the first month any category had spending, so a new
// user's chart doesn't open with a long flat stretch at $0. Keeps at least
// the last month.
export function firstMonthWithSpending(categories: HistoryCategory[], monthCount: number) {
  const first = Array.from({ length: monthCount }, (_, i) => i).find((i) =>
    categories.some((c) => Number(c.spent[i]) > 0),
  )
  return first ?? Math.max(0, monthCount - 1)
}

export type TrendLine = { name: string; emoji: string | null; color: string; spent: string[] }

const lineName = (line: TrendLine) => (line.emoji ? `${line.emoji} ${line.name}` : line.name)

// The Category trends chart: a smooth line per category, a month per point.
// Hovering a month lists every line's amount for it, biggest first. With only
// one month there's no line to draw, so each category shows as a dot, and
// hovering a dot shows its amount.
export function categoryTrendsOption(months: string[], lines: TrendLine[]): ChartOption {
  const single = months.length === 1
  return {
    grid: {
      top: 16,
      right: 12,
      bottom: 4,
      left: 4,
      outerBoundsMode: 'same',
      outerBoundsContain: 'axisLabel',
    },
    tooltip: {
      ...tooltip,
      trigger: single ? 'item' : 'axis',
      order: 'valueDesc',
      // The hover line sits behind the dots (z), not across them
      axisPointer: { type: 'line', z: 0, lineStyle: { color: chartColors.violetPale } },
      valueFormatter: (value: unknown) => formatMoney(String(value)),
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: months.map(shortMonth),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { ...axisLabel, fontSize: 13, margin: 14 },
    },
    yAxis: {
      type: 'value',
      axisLabel: { ...axisLabel, formatter: shortMoney },
      splitLine: { lineStyle: { color: chartColors.line } },
    },
    series: lines.map((line) => ({
      name: lineName(line),
      type: 'line',
      smooth: 0.35,
      data: line.spent.map(Number),
      symbol: 'circle',
      symbolSize: single ? 12 : 7,
      showSymbol: single,
      lineStyle: { color: line.color, width: 2.25 },
      itemStyle: { color: line.color, borderColor: '#fff', borderWidth: single ? 3 : 2 },
    })),
  }
}

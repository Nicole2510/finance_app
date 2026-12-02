import type { ChartOption } from './echarts'
import { shortMonth } from './spending'
import { axisLabel, chartColors, shareColors, shortMoney, tooltip } from './theme'
import { formatMoney } from '../money'

export type MonthSplit = { month: string; needs: string; wants: string; savings: string }

const STACK = [
  { key: 'needs', name: 'Needs', color: shareColors.needs },
  { key: 'wants', name: 'Wants', color: shareColors.wants },
  { key: 'savings', name: 'Savings & debt', color: shareColors.savings },
] as const

// The Overview's monthly spending chart: one bar per month, stacked as
// Needs, Wants, then Savings & debt on top
export function monthlySpendingOption(months: MonthSplit[]): ChartOption {
  return {
    grid: {
      top: 12,
      right: 4,
      bottom: 4,
      left: 4,
      outerBoundsMode: 'same',
      outerBoundsContain: 'axisLabel',
    },
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(243, 240, 250, 0.8)' } },
      valueFormatter: (value: unknown) => formatMoney(String(value)),
    },
    xAxis: {
      type: 'category',
      data: months.map((m) => shortMonth(m.month)),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { ...axisLabel, fontSize: 13 },
    },
    yAxis: {
      type: 'value',
      axisLabel: { ...axisLabel, formatter: shortMoney },
      splitLine: { lineStyle: { color: chartColors.line, type: [3, 4] } },
    },
    series: STACK.map((s, i) => ({
      name: s.name,
      type: 'bar',
      stack: 'spent',
      data: months.map((m) => Number(m[s.key])),
      // Only the top piece gets rounded corners
      itemStyle: {
        color: s.color,
        borderRadius: i === STACK.length - 1 ? [6, 6, 0, 0] : 0,
      },
      barMaxWidth: 36,
    })),
  }
}

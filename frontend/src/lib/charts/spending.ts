import type { ChartOption } from './echarts'
import { axisLabel, chartColors, shortMoney, tooltip } from './theme'
import { formatMoney } from '../money'

export const shortMonth = (month: string) =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-CA', { month: 'short' })

// The Budgets spending chart: a violet bar per month, plus a grey bar for
// this month's budget beside the last one
export function spendingOption(
  months: { month: string; spent: string }[],
  budget: string,
): ChartOption {
  const last = months[months.length - 1]?.month
  const hasBudget = Number(budget) > 0
  return {
    // Keep the axis labels inside the chart's box (ECharts 6's replacement for containLabel)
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
      valueFormatter: (value: unknown) => (value == null ? '' : formatMoney(String(value))),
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
    series: [
      {
        name: 'Spent',
        type: 'bar',
        data: months.map((m) => Number(m.spent)),
        itemStyle: { color: chartColors.violet, borderRadius: [6, 6, 0, 0] },
        barMaxWidth: 44,
        barGap: '10%',
      },
      {
        name: 'Budget',
        type: 'bar',
        // Only this month has a budget bar
        data: months.map((m) => (m.month === last && hasBudget ? Number(budget) : null)),
        itemStyle: { color: chartColors.budget, borderRadius: [6, 6, 0, 0] },
        barMaxWidth: 44,
      },
    ],
  }
}

import type { ChartOption } from './echarts'
import { shortMonth } from './spending'
import { axisLabel, chartColors, chartFont, shortMoney, tooltip } from './theme'
import { formatMoney, sumAmounts } from '../money'

type Month = { month: string; spent: string }

export type HistoryMonth = {
  month: string
  spent: string // every expense
  needs: string
  wants: string
  savings: string // savings, debt and investments together
  debt: string // debt repayments on their own
}

// What counts as spending on Trends: needs, wants and debt repayments. Money
// moved to savings or investments is still yours, so it's left out.
export function spendingOnly(months: HistoryMonth[]): Month[] {
  return months.map((m) => ({ month: m.month, spent: sumAmounts([m.needs, m.wants, m.debt]) }))
}

// Drops the empty months before your first spending, so a new user's chart
// doesn't start with a long flat line at $0. Keeps at least the last month.
export function fromFirstSpending<T extends Month>(months: T[]): T[] {
  const first = months.findIndex((m) => Number(m.spent) > 0)
  return first === -1 ? months.slice(-1) : months.slice(first)
}

// The Trends spending chart: a smooth line with a soft fill, a month per
// point, and the highest month marked with a dot, its amount and a dotted
// line down to the axis. With only one month there's no line to draw, so it
// shows that month as a dot with a dotted line down; its amount shows on hover.
export function spendingOverTimeOption(months: Month[]): ChartOption {
  const values = months.map((m) => Number(m.spent))
  const highest = values.length > 0 ? values.indexOf(Math.max(...values)) : -1
  const showHighest = highest !== -1 && values[highest] > 0 && values.length > 1
  const single = values.length === 1
  // A dotted line from a month's point down to $0, drawn behind the dots (z)
  const dropLine = (index: number) => ({
    z: 1,
    silent: true,
    symbol: 'none',
    label: { show: false },
    lineStyle: { color: chartColors.violet, type: [3, 4], width: 1 },
    data: [[{ coord: [index, values[index]] }, { coord: [index, 0] }]],
  })

  return {
    grid: {
      top: 56,
      right: 12,
      bottom: 4,
      left: 4,
      outerBoundsMode: 'same',
      outerBoundsContain: 'axisLabel',
    },
    tooltip: {
      ...tooltip,
      // One month: only hovering the dot shows its amount
      trigger: single ? 'item' : 'axis',
      // The hover line sits behind the dots (z), not across them
      axisPointer: { type: 'line', z: 0, lineStyle: { color: chartColors.violetPale } },
      valueFormatter: (value: unknown) => formatMoney(String(value)),
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: months.map((m) => shortMonth(m.month)),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { ...axisLabel, fontSize: 13, margin: 14 },
    },
    yAxis: {
      type: 'value',
      axisLabel: { ...axisLabel, formatter: shortMoney },
      splitLine: { lineStyle: { color: chartColors.line } },
    },
    series: [
      {
        name: 'Spent',
        type: 'line',
        smooth: 0.35,
        data: values,
        symbol: 'circle',
        symbolSize: single ? 12 : 7,
        showSymbol: single,
        lineStyle: { color: chartColors.violet, width: 2.5 },
        itemStyle: { color: chartColors.violet, borderColor: '#fff', borderWidth: single ? 3 : 2 },
        // Fades from soft violet under the line to nothing at the bottom
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(109, 63, 208, 0.30)' },
              { offset: 1, color: 'rgba(109, 63, 208, 0)' },
            ],
          },
        },
        markPoint: showHighest
          ? {
              z: 10, // above the dotted line
              symbol: 'circle',
              symbolSize: 12,
              itemStyle: { color: chartColors.violet, borderColor: '#fff', borderWidth: 3 },
              label: {
                show: true,
                position: 'top',
                distance: 10,
                // Whole dollars, like the rest of the page: "$2,780"
                formatter: `{a|Highest}\n{b|$${Math.round(values[highest]).toLocaleString('en-CA')}}`,
                rich: {
                  a: {
                    color: chartColors.slate,
                    fontSize: 12,
                    fontFamily: chartFont,
                    lineHeight: 18,
                  },
                  b: {
                    color: chartColors.ink,
                    fontSize: 15,
                    fontWeight: 600,
                    fontFamily: chartFont,
                    lineHeight: 20,
                  },
                },
              },
              data: [{ coord: [highest, values[highest]] }],
            }
          : undefined,
        markLine: showHighest
          ? dropLine(highest)
          : single && values[0] > 0
            ? dropLine(0)
            : undefined,
      },
    ],
  }
}

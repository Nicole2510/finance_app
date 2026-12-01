import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import EChart from '../charts/EChart'
import type { ChartOption } from '../../lib/charts/echarts'
import { chartColors, tooltip } from '../../lib/charts/theme'
import { formatMoney } from '../../lib/money'
import { leftToSpend } from '../../lib/overview'
import type { BudgetLine, MonthIncome } from '../../lib/types'

const LEGEND = [
  { label: 'Spent', color: chartColors.violet },
  { label: 'Budgeted', color: chartColors.violetPale },
  { label: 'Unallocated', color: chartColors.amber },
]

// A half ring of this month's income: spent, still in budgets, not budgeted
function LeftToSpendCard({ income, lines }: { income: MonthIncome; lines: BudgetLine[] }) {
  const split = leftToSpend(income, lines)
  const noIncome = Number(income.received) === 0
  const over = Number(split.left) < 0

  const option = useMemo<ChartOption>(
    () => ({
      tooltip: {
        ...tooltip,
        trigger: 'item',
        valueFormatter: (value: unknown) => formatMoney(String(value)),
      },
      series: [
        {
          type: 'pie',
          radius: ['72%', '96%'],
          center: ['50%', '86%'],
          startAngle: 180,
          endAngle: 0,
          padAngle: 2,
          itemStyle: { borderRadius: 10 },
          label: { show: false },
          emphasis: { scale: false },
          data: noIncome
            ? [{ value: 1, name: 'No income yet', itemStyle: { color: chartColors.line } }]
            : [
                {
                  value: Number(split.spent),
                  name: 'Spent',
                  itemStyle: { color: chartColors.violet },
                },
                {
                  value: Number(split.inBudgets),
                  name: 'Budgeted',
                  itemStyle: { color: chartColors.violetPale },
                },
                {
                  value: Number(split.unallocated),
                  name: 'Unallocated',
                  itemStyle: { color: chartColors.amber },
                },
              ],
        },
      ],
    }),
    [split.spent, split.inBudgets, split.unallocated, noIncome],
  )

  return (
    <section className="flex flex-col items-center justify-center gap-[18px] rounded-[26px] bg-card p-6">
      <div className="relative w-full max-w-[320px]">
        <EChart
          option={option}
          label={`This month's income: ${formatMoney(split.spent)} spent, ${formatMoney(split.inBudgets)} still budgeted, ${formatMoney(split.unallocated)} unallocated`}
          className="aspect-[1.6]"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-1 text-center">
          <p
            className={cn(
              'text-[38px] font-semibold tracking-tight tabular-nums',
              over && 'text-destructive',
            )}
          >
            <span className="text-[#b9b4c9]">{over ? '−$' : '$'}</span>
            {Math.round(Math.abs(Number(split.left))).toLocaleString('en-CA')}
          </p>
          <p className="text-sm text-muted-foreground">
            {noIncome ? 'No income yet' : over ? 'Spent more than received' : 'Left to spend'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-[18px] text-sm">
        {LEGEND.map((l) => (
          <span key={l.label} className="flex items-center gap-2">
            <span className="size-2.5 rounded-full" style={{ background: l.color }} aria-hidden />
            {l.label}
          </span>
        ))}
      </div>
    </section>
  )
}

export default LeftToSpendCard

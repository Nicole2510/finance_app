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
  { label: 'Unallocated', color: chartColors.peach },
]

const whole = (amount: string) => Math.round(Math.abs(Number(amount))).toLocaleString('en-CA')

// A ring of this month's income: spent, still in budgets, not budgeted, with
// what's left in the middle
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
          radius: ['74%', '96%'],
          padAngle: 2,
          itemStyle: { borderRadius: 8 },
          label: { show: false },
          emphasis: { scale: false },
          // Start at the top and go clockwise, like a clock
          startAngle: 90,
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
                  itemStyle: { color: chartColors.peach },
                },
              ],
        },
      ],
    }),
    [split.spent, split.inBudgets, split.unallocated, noIncome],
  )

  return (
    <section className="flex flex-col gap-3.5 rounded-[22px] bg-card p-5">
      <h2 className="text-lg font-medium">Left to spend</h2>
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <div className="relative w-full max-w-[260px]">
          <EChart
            option={option}
            label={`This month's income: ${formatMoney(split.spent)} spent, ${formatMoney(split.inBudgets)} still budgeted, ${formatMoney(split.unallocated)} unallocated`}
            className="aspect-square"
          />
          <div className="pointer-events-none absolute inset-0 grid place-content-center px-12 text-center">
            <p
              className={cn(
                'text-[34px] font-semibold tracking-tight tabular-nums',
                over && 'text-destructive',
              )}
            >
              <span className="text-[#b9b4c9]">{over ? '−$' : '$'}</span>
              {whole(split.left)}
            </p>
            <p className="text-sm leading-snug text-muted-foreground">
              {noIncome
                ? 'No income yet'
                : over
                  ? 'Spent more than received'
                  : `of $${whole(income.received)} received`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap justify-center gap-x-[18px] gap-y-2 text-sm">
          {LEGEND.map((l) => (
            <span key={l.label} className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: l.color }} aria-hidden />
              {l.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}

export default LeftToSpendCard

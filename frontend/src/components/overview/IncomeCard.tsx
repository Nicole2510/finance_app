import { Link } from 'react-router'
import { cn } from '@/lib/utils'
import { today } from '../../lib/dates'
import { payTimeline } from '../../lib/overview'
import type { MonthIncome } from '../../lib/types'
import { useHoverTip } from './useHoverTip'

const VIOLET = '#6d3fd0'

const whole = (amount: string) => `$${Math.round(Number(amount)).toLocaleString('en-CA')}`

const monthName = (month: string, style: 'long' | 'short') =>
  new Date(`${month}-01T00:00:00`).toLocaleDateString('en-CA', { month: style })

const TONE = {
  neutral: 'text-foreground',
  short: 'text-destructive',
  good: 'text-[#2f8a5b]',
}

// Money received this month against what the pay schedules expect, with
// each expected payday on a line across the month
function IncomeCard({ income, month }: { income: MonthIncome; month: string }) {
  const { tipProps, tip } = useHoverTip()
  const t = payTimeline(income, month, today())
  const short = monthName(month, 'short')
  // Where a day sits along the line, from the 1st (0%) to the last day (100%)
  const at = (day: number) => `${((day - 1) / (t.days - 1)) * 100}%`
  const isToday = t.upTo > 0 && t.upTo < t.days && month === today().slice(0, 7)
  const paydayCount = `${t.paydays.length} ${t.paydays.length === 1 ? 'payday' : 'paydays'}`

  return (
    <section className="relative flex min-h-[190px] flex-col gap-3 rounded-[22px] bg-card p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-medium">Income</h2>
        <span className="text-sm text-muted-foreground">{monthName(month, 'long')}</span>
      </div>

      {/* Centred in whatever height the row gives the card */}
      <div className="flex flex-1 flex-col justify-center gap-3">
        <div>
          <p className="text-[34px] font-semibold tracking-[-0.02em] tabular-nums">
            {whole(income.received)}
          </p>
          <p className="text-sm text-muted-foreground">
            {t.status ? `of ${whole(income.expected)} expected` : 'Received this month'}
          </p>
        </div>

        {/* The month as a line: filled up to today, a dot on each payday */}
        <div
          className="relative mx-1.5 h-11"
          role="group"
          aria-label={
            t.paydays.length > 0 ? `Paydays in ${monthName(month, 'long')}` : 'No paydays set up'
          }
        >
          <span className="absolute inset-x-0 top-[13px] h-0.5 rounded-full bg-border" />
          <span
            className="absolute top-[13px] left-0 h-0.5 rounded-full bg-primary"
            style={{ width: t.upTo > 0 ? at(t.upTo) : 0 }}
          />
          {isToday && (
            <span
              className="absolute top-0.5 h-6 w-0.5 -translate-x-px rounded-full bg-foreground/55"
              style={{ left: at(t.upTo) }}
            />
          )}
          {t.paydays.map((p) => (
            <span
              key={p.day}
              {...tipProps(`Payday · ${short} ${p.day}`, p.amount, VIOLET)}
              className={cn(
                'absolute top-1.5 size-4 -translate-x-2 cursor-pointer rounded-full outline-none hover:ring-4 hover:ring-primary/25 focus-visible:ring-4 focus-visible:ring-primary/25',
                p.passed
                  ? 'bg-primary shadow-[0_0_0_3px_var(--color-card)]'
                  : 'border-2 border-primary bg-card',
              )}
              style={{ left: at(p.day) }}
            />
          ))}
          {/* Dates under the line: the month's ends, and today */}
          <span className="absolute top-7 left-0 text-[11px] text-muted-foreground tabular-nums">
            {short} 1
          </span>
          <span className="absolute top-7 right-0 text-[11px] text-muted-foreground tabular-nums">
            {short} {t.days}
          </span>
          {isToday && (
            <span
              className="absolute top-7 -translate-x-1/2 bg-card px-1 text-[11px] font-semibold"
              style={{ left: at(t.upTo) }}
            >
              Today
            </span>
          )}
        </div>

        <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px]">
          {t.status ? (
            <>
              <span className={cn('font-medium tabular-nums', TONE[t.status.tone])}>
                {t.status.text}
              </span>
              <span className="text-muted-foreground tabular-nums">
                {t.next
                  ? `Next pay · ${short} ${t.next.day} · ${whole(t.next.amount)}`
                  : paydayCount}
              </span>
            </>
          ) : (
            <>
              <span className="text-muted-foreground">
                Add your pay schedule to see paydays here
              </span>
              <Link
                to="/categories?open=sources"
                className="font-medium text-primary underline-offset-3 hover:underline"
              >
                Set up pay
              </Link>
            </>
          )}
        </div>
      </div>
      {tip}
    </section>
  )
}

export default IncomeCard

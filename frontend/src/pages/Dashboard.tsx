import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useUser } from '@clerk/react'
import { Plus } from 'lucide-react'
import { useApiFetch } from '../lib/api'
import { currentMonth, shiftMonth } from '../lib/dates'
import type { Account, BudgetMonth } from '../lib/types'
import MonthSwitcher from '../components/transactions/MonthSwitcher'
import AccountsCard from '../components/overview/AccountsCard'
import SpendingPlanCard from '../components/overview/SpendingPlanCard'
import IncomeCard from '../components/overview/IncomeCard'
import CategoryCompareCard from '../components/overview/CategoryCompareCard'
import WhereItWentCard from '../components/overview/WhereItWentCard'
import BudgetVsActualCard from '../components/overview/BudgetVsActualCard'
import type { MonthSplit } from '../lib/charts/monthly'
import { FormError } from '../components/form'

// The chart library only downloads when a chart is on screen
const LeftToSpendCard = lazy(() => import('../components/overview/LeftToSpendCard'))
const MonthlySpendingCard = lazy(() => import('../components/overview/MonthlySpendingCard'))

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

type History = { months: (MonthSplit & { spent: string })[] }

// A card-shaped space while a chart loads, so the page doesn't jump
const chartPlaceholder = <div className="min-h-[260px] rounded-[22px] bg-card" />

// The Overview: your money at a glance for one month
function Dashboard() {
  const apiFetch = useApiFetch()
  const { user } = useUser()
  // The month lives in the URL (?month=2026-11), like on Budgets
  const [params, setParams] = useSearchParams()
  const month = params.get('month') ?? currentMonth()

  const [accounts, setAccounts] = useState<Account[] | null>(null)
  // Stored with the month it's for, so a slow answer can't show on the wrong month
  const [result, setResult] = useState<{
    month: string
    data?: BudgetMonth
    error?: string
  } | null>(null)

  useEffect(() => {
    apiFetch<Account[]>('/api/accounts')
      .then(setAccounts)
      .catch(() => setAccounts([]))
  }, [apiFetch])

  // Last month's categories, for the comparison card
  const [previous, setPrevious] = useState<{
    month: string
    lines: BudgetMonth['categories']
  } | null>(null)
  useEffect(() => {
    let stale = false
    apiFetch<BudgetMonth>(`/api/budgets/${shiftMonth(month, -1)}`)
      .then((data) => !stale && setPrevious({ month, lines: data.categories }))
      .catch(() => !stale && setPrevious({ month, lines: [] }))
    return () => {
      stale = true
    }
  }, [apiFetch, month])

  // The last 6 months of spending, for the monthly chart
  const [history, setHistory] = useState<{ month: string; data: History } | null>(null)
  useEffect(() => {
    let stale = false
    apiFetch<History>(`/api/budgets/${month}/history`)
      .then((data) => !stale && setHistory({ month, data }))
      .catch(() => !stale && setHistory({ month, data: { months: [] } }))
    return () => {
      stale = true
    }
  }, [apiFetch, month])

  useEffect(() => {
    let stale = false
    apiFetch<BudgetMonth>(`/api/budgets/${month}`)
      .then((data) => !stale && setResult({ month, data }))
      .catch((err: Error) => !stale && setResult({ month, error: err.message }))
    return () => {
      stale = true
    }
  }, [apiFetch, month])

  const current = result?.month === month ? result : null
  const data = current?.data
  const months = history?.month === month ? history.data.months : null
  const lastMonth = previous?.month === month ? previous.lines : null

  return (
    <div className="-m-8 min-h-[calc(100dvh)] bg-[#f4f3f8] p-8 max-[860px]:-mx-4 max-[860px]:-mt-6 max-[860px]:px-4 max-[860px]:pt-6">
      {/* Columns follow the space beside the sidebar, not the whole screen */}
      <div className="@container flex flex-col gap-[18px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[clamp(26px,2.6vw,34px)] font-semibold tracking-[-0.02em]">
            {greeting()}
            {user?.firstName ? `, ${user.firstName}` : ''}!
          </h1>
          <Link
            to="/transactions"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-[15px] font-medium text-primary-foreground no-underline hover:bg-primary/90"
          >
            <Plus size={16} aria-hidden /> Add transaction
          </Link>
        </div>

        <div className="rounded-[14px] bg-card self-start">
          <MonthSwitcher month={month} onChange={(m) => setParams({ month: m })} />
        </div>

        {current?.error ? (
          <FormError>{current.error}</FormError>
        ) : !data || !accounts ? (
          <p>Loading...</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2 @5xl:grid-cols-3 @3xl:@max-5xl:[&>*:last-child]:col-span-2">
              <AccountsCard accounts={accounts} />
              <SpendingPlanCard lines={data.categories} />
              <Suspense fallback={chartPlaceholder}>
                <LeftToSpendCard income={data.income} lines={data.categories} />
              </Suspense>
            </div>
            <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2 @5xl:grid-cols-3 @3xl:@max-5xl:[&>*:last-child]:col-span-2">
              <IncomeCard income={data.income} month={month} />
              {lastMonth ? (
                <CategoryCompareCard month={month} now={data.categories} last={lastMonth} />
              ) : (
                <div className="min-h-[190px] rounded-[22px] bg-primary/80" />
              )}
              <WhereItWentCard lines={data.categories} />
            </div>
            <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2">
              <BudgetVsActualCard income={data.income} lines={data.categories} />
              {months ? (
                <Suspense fallback={chartPlaceholder}>
                  <MonthlySpendingCard months={months} />
                </Suspense>
              ) : (
                chartPlaceholder
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default Dashboard

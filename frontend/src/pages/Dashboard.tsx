import { lazy, Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useApiFetch } from '../lib/api'
import { currentMonth, shiftMonth } from '../lib/dates'
import type { Account, BudgetMonth } from '../lib/types'
import MonthSwitcher from '../components/transactions/MonthSwitcher'
import AccountsCard from '../components/overview/AccountsCard'
import OverviewHeader from '../components/overview/OverviewHeader'
import OverviewTabs from '../components/overview/OverviewTabs'
import SpendingPlanCard from '../components/overview/SpendingPlanCard'
import IncomeCard from '../components/overview/IncomeCard'
import CategoryCompareCard from '../components/overview/CategoryCompareCard'
import WhereItWentCard from '../components/overview/WhereItWentCard'
import LoadingCard from '../components/overview/LoadingCard'
import Spinner from '../components/Spinner'
import { FormError } from '../components/form'

// The chart library only downloads when a chart is on screen
const LeftToSpendCard = lazy(() => import('../components/overview/LeftToSpendCard'))

// A month's numbers, and last month's categories for the comparison card
type MonthData = { data: BudgetMonth; last: BudgetMonth['categories'] }

// While a new month loads, a soft shade covers the cards (so nothing can be
// clicked) with a spinner in the middle. It waits 300ms before showing, so a
// quick change goes straight to the new numbers.
function MonthShade() {
  return (
    <div className="absolute -inset-1.5 z-10 grid animate-appear-late justify-items-center rounded-[26px] bg-[#f4f3f8]/60 backdrop-blur-[1.5px]">
      {/* Sticky, so it stays in view on a long page */}
      <Spinner label="Loading this month" className="sticky top-[40vh] self-start pt-[18vh]" />
    </div>
  )
}

// The Overview: your money at a glance for one month. The page and the card
// outlines show straight away; each card fills in when its data arrives.
function Dashboard() {
  const apiFetch = useApiFetch()
  // The month lives in the URL (?month=2026-11), like on Budgets
  const [params, setParams] = useSearchParams()
  const month = params.get('month') ?? currentMonth()

  const [accounts, setAccounts] = useState<Account[] | null>(null)
  // The last month that loaded. Stored with its month, so a slow answer can't
  // show as the wrong month, and so it can stay up while the next one loads.
  const [result, setResult] = useState<{
    month: string
    data?: MonthData
    error?: string
  } | null>(null)

  useEffect(() => {
    apiFetch<Account[]>('/api/accounts')
      .then(setAccounts)
      .catch(() => setAccounts([]))
  }, [apiFetch])

  // This month and last month together, so the cards always match each other.
  // Last month failing only empties the comparison.
  useEffect(() => {
    let stale = false
    Promise.all([
      apiFetch<BudgetMonth>(`/api/budgets/${month}`),
      apiFetch<BudgetMonth>(`/api/budgets/${shiftMonth(month, -1)}`)
        .then((d) => d.categories)
        .catch(() => []),
    ])
      .then(([data, last]) => !stale && setResult({ month, data: { data, last } }))
      .catch((err: Error) => !stale && setResult({ month, error: err.message }))
    return () => {
      stale = true
    }
  }, [apiFetch, month])

  // What's on screen: the chosen month, or the previous one while it loads
  const shown = result?.data ? { month: result.month, ...result.data } : null
  const refreshing = result?.month !== month
  const error = result?.month === month ? result.error : undefined

  return (
    <div className="-m-8 min-h-[calc(100dvh)] bg-[#f4f3f8] p-8 max-[860px]:-mx-4 max-[860px]:-mt-6 max-[860px]:px-4 max-[860px]:pt-6">
      {/* Columns follow the space beside the sidebar, not the whole screen */}
      <div className="@container flex flex-col gap-[18px]">
        <OverviewHeader />

        <div className="flex flex-wrap items-center gap-3">
          <OverviewTabs />
          <div className="rounded-[14px] bg-card">
            <MonthSwitcher month={month} onChange={(m) => setParams({ month: m })} />
          </div>
        </div>

        {error ? (
          <FormError>{error}</FormError>
        ) : (
          <div aria-busy={refreshing} className="relative flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2 @5xl:grid-cols-3 @3xl:@max-5xl:[&>*:last-child]:col-span-2">
              {accounts ? (
                <AccountsCard accounts={accounts} />
              ) : (
                <LoadingCard title="My accounts" shape="accounts" className="min-h-[260px]" />
              )}
              {shown ? (
                <SpendingPlanCard lines={shown.data.categories} month={shown.month} />
              ) : (
                <LoadingCard title="Spending plan" shape="plan" className="min-h-[260px]" />
              )}
              {shown ? (
                <Suspense fallback={<LoadingCard title="Left to spend" shape="ring" />}>
                  <LeftToSpendCard income={shown.data.income} lines={shown.data.categories} />
                </Suspense>
              ) : (
                <LoadingCard title="Left to spend" shape="ring" className="min-h-[260px]" />
              )}
            </div>
            <div className="grid grid-cols-1 gap-4 @3xl:grid-cols-2 @5xl:grid-cols-3 @3xl:@max-5xl:[&>*:last-child]:col-span-2">
              {shown ? (
                <>
                  <IncomeCard income={shown.data.income} month={shown.month} />
                  <CategoryCompareCard
                    month={shown.month}
                    now={shown.data.categories}
                    last={shown.last}
                  />
                  <WhereItWentCard lines={shown.data.categories} />
                </>
              ) : (
                <>
                  <LoadingCard title="Income" shape="income" />
                  <LoadingCard title="Top 5 expenses" shape="list" violet />
                  <LoadingCard title="Where it went" shape="donut" />
                </>
              )}
            </div>
            {/* Only when switching months: on first load the skeleton cards show it */}
            {refreshing && shown && <MonthShade />}
          </div>
        )}
      </div>
    </div>
  )
}

export default Dashboard

import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useUser } from '@clerk/react'
import { Plus } from 'lucide-react'
import { useApiFetch } from '../lib/api'
import { currentMonth } from '../lib/dates'
import type { Account, BudgetMonth } from '../lib/types'
import MonthSwitcher from '../components/transactions/MonthSwitcher'
import AccountsCard from '../components/overview/AccountsCard'
import SpendingPlanCard from '../components/overview/SpendingPlanCard'
import IncomeCard from '../components/overview/IncomeCard'
import SpendingTrendCard from '../components/overview/SpendingTrendCard'
import WhereItWentCard from '../components/overview/WhereItWentCard'
import { FormError } from '../components/form'

// The chart library only downloads when a chart is on screen
const LeftToSpendCard = lazy(() => import('../components/overview/LeftToSpendCard'))

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

type History = { months: { month: string; spent: string }[] }

// A card-shaped space while a chart loads, so the page doesn't jump
const chartPlaceholder = <div className="min-h-[300px] rounded-[26px] bg-card" />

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

  // The last 6 months of spending, for the trend card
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

  return (
    <div className="-m-8 min-h-[calc(100dvh)] bg-[#f4f3f8] p-9 max-[860px]:-mx-4 max-[860px]:-mt-6 max-[860px]:px-4 max-[860px]:pt-6">
      <div className="flex max-w-[1200px] flex-col gap-[22px]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-[clamp(32px,4vw,44px)] font-semibold tracking-[-0.02em]">
            {greeting()}
            {user?.firstName ? `, ${user.firstName}` : ''}!
          </h1>
          <Link
            to="/transactions"
            className="inline-flex items-center gap-2.5 rounded-full bg-primary px-[26px] py-3.5 font-medium text-primary-foreground no-underline hover:bg-primary/90"
          >
            <Plus size={18} aria-hidden /> Add transaction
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
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-5">
              <AccountsCard accounts={accounts} />
              <SpendingPlanCard lines={data.categories} />
              <Suspense fallback={chartPlaceholder}>
                <LeftToSpendCard income={data.income} lines={data.categories} />
              </Suspense>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,340px),1fr))] gap-5">
              <IncomeCard income={data.income} month={month} />
              {months ? (
                <SpendingTrendCard months={months} />
              ) : (
                <div className="min-h-[230px] rounded-[26px] bg-primary/80" />
              )}
              <WhereItWentCard lines={data.categories} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default Dashboard

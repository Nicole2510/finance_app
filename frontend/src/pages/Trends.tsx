import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { useApiFetch } from '../lib/api'
import { currentMonth } from '../lib/dates'
import { spendingOnly, type HistoryMonth } from '../lib/charts/trend'
import type { HistoryCategory } from '../lib/charts/categories'
import MonthSwitcher from '../components/transactions/MonthSwitcher'
import OverviewHeader from '../components/overview/OverviewHeader'
import OverviewTabs from '../components/overview/OverviewTabs'
import LoadingCard from '../components/overview/LoadingCard'
import MonthShade from '../components/overview/MonthShade'
import { FormError } from '../components/form'

// The chart library only downloads when a chart is on screen
const SpendingOverTimeCard = lazy(() => import('../components/trends/SpendingOverTimeCard'))
const CategoryTrendsCard = lazy(() => import('../components/trends/CategoryTrendsCard'))

type History = { months: HistoryMonth[]; categories: HistoryCategory[] }

// Each card's outline while its data or chart code loads
const spendingLoading = <LoadingCard title="Spending over time" shape="trend" />
const categoriesLoading = <LoadingCard title="Category trends" shape="lines" />

// The Trends tab: how your money changes over the months up to the one chosen
function Trends() {
  const apiFetch = useApiFetch()
  // The month lives in the URL (?month=2026-11), shared with the Overview tab
  const [params, setParams] = useSearchParams()
  const month = params.get('month') ?? currentMonth()

  // The 12 months up to the chosen one. Stored with the month it's for, so a
  // slow answer can't show on the wrong month, and so it can stay up while
  // the next month loads.
  const [result, setResult] = useState<{
    month: string
    data?: History
    error?: string
  } | null>(null)
  useEffect(() => {
    let stale = false
    apiFetch<History>(`/api/budgets/${month}/history?months=12`)
      .then((data) => !stale && setResult({ month, data }))
      .catch((err: Error) => !stale && setResult({ month, error: err.message }))
    return () => {
      stale = true
    }
  }, [apiFetch, month])
  // What's on screen: the chosen month, or the previous one while it loads
  const data = result?.data
  const refreshing = result?.month !== month
  const error = result?.month === month ? result.error : undefined
  // Needs, wants and debt per month, worked out once per answer from the server
  const spending = useMemo(() => (data ? spendingOnly(data.months) : null), [data])
  const monthKeys = useMemo(() => data?.months.map((m) => m.month) ?? [], [data])

  return (
    <div className="-m-8 min-h-[calc(100dvh)] bg-[#f4f3f8] p-8 max-[860px]:-mx-4 max-[860px]:-mt-6 max-[860px]:px-4 max-[860px]:pt-6">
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
          <div aria-busy={refreshing} className="relative flex flex-col gap-[18px]">
            {spending && data ? (
              <>
                <Suspense fallback={spendingLoading}>
                  <SpendingOverTimeCard months={spending} />
                </Suspense>
                <Suspense fallback={categoriesLoading}>
                  <CategoryTrendsCard months={monthKeys} categories={data.categories} />
                </Suspense>
              </>
            ) : (
              <>
                {spendingLoading}
                {categoriesLoading}
              </>
            )}
            {/* Only when switching months: on first load the skeleton cards show it */}
            {refreshing && data && <MonthShade />}
          </div>
        )}
      </div>
    </div>
  )
}

export default Trends

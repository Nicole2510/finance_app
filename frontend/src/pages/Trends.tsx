import { useSearchParams } from 'react-router'
import { currentMonth } from '../lib/dates'
import MonthSwitcher from '../components/transactions/MonthSwitcher'
import OverviewHeader from '../components/overview/OverviewHeader'
import OverviewTabs from '../components/overview/OverviewTabs'

// The Trends tab: how your money changes over the months up to the one chosen
function Trends() {
  // The month lives in the URL (?month=2026-11), shared with the Overview tab
  const [params, setParams] = useSearchParams()
  const month = params.get('month') ?? currentMonth()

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

        {/* Where the charts will go */}
        <section className="flex min-h-[320px] flex-col gap-3.5 rounded-[22px] bg-card p-5">
          <h2 className="text-lg font-medium">Spending over time</h2>
          <p className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            The 12-month chart comes next.
          </p>
        </section>
      </div>
    </div>
  )
}

export default Trends

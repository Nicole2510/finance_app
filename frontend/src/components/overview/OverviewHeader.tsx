import { Link } from 'react-router'
import { useUser } from '@clerk/react'
import { Plus } from 'lucide-react'

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

// The top of the Overview and Trends tabs: a greeting and Add transaction
function OverviewHeader() {
  const { user } = useUser()
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-[clamp(26px,2.6vw,34px)] font-semibold tracking-[-0.02em]">
        {greeting()}
        {user?.firstName ? `, ${user.firstName}` : ''}!
      </h1>
      <Link
        to="/transactions?open=new"
        className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-[15px] font-medium text-primary-foreground no-underline hover:bg-primary/90"
      >
        <Plus size={16} aria-hidden /> Add transaction
      </Link>
    </div>
  )
}

export default OverviewHeader

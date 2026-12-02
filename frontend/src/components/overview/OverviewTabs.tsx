import { NavLink, useLocation } from 'react-router'
import { cn } from '@/lib/utils'

const TABS = [
  { to: '/dashboard', label: 'Overview' },
  { to: '/dashboard/trends', label: 'Trends' },
]

// Overview | Trends. Each tab is a link; the open one is highlighted.
// The links keep the address's ?month=, so switching tabs keeps your month.
function OverviewTabs() {
  const { search } = useLocation()
  return (
    <nav aria-label="Overview pages" className="flex gap-1 rounded-[14px] bg-card p-1">
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={{ pathname: t.to, search }}
          // "end" so Overview isn't also highlighted on /dashboard/trends
          end
          className={({ isActive }) =>
            cn(
              'rounded-[10px] px-4 py-1.5 text-[15px] no-underline transition-colors',
              isActive
                ? 'bg-accent font-medium text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )
          }
        >
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}

export default OverviewTabs

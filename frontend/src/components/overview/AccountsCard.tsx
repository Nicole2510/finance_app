import { Link } from 'react-router'
import { CreditCard, Plus } from 'lucide-react'
import { accountTypes } from '../../lib/accountTypes'
import { formatMoney } from '../../lib/money'
import { accountGroups, mainAccount, netWorth } from '../../lib/overview'
import type { Account } from '../../lib/types'

// The faint contactless symbol in the card's corner
function Contactless() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      aria-hidden
      className="opacity-90"
    >
      <path d="M8.5 7.5a6 6 0 0 1 0 9" />
      <path d="M12 5a9.5 9.5 0 0 1 0 14" />
      <path d="M15.5 2.5a13 13 0 0 1 0 19" />
    </svg>
  )
}

// The main account drawn as a bank card, with net worth and each type's total
function AccountsCard({ accounts }: { accounts: Account[] }) {
  const main = mainAccount(accounts)
  const groups = accountGroups(accounts)

  return (
    <section className="flex flex-col gap-[18px] rounded-[26px] bg-card p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-[22px] font-medium">My accounts</h2>
        <Link
          to="/accounts"
          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-4 py-2 text-sm font-medium text-foreground no-underline hover:bg-accent"
        >
          <Plus size={15} aria-hidden /> Add account
        </Link>
      </div>

      {main ? (
        <div className="relative pb-[18px] pl-[18px]">
          {/* A second card peeking out behind */}
          <div className="absolute top-[18px] right-[18px] left-0 aspect-[1.586] rounded-[18px] bg-gradient-to-br from-[#d9cff7] to-[#b8a6ee]" />
          <div className="relative flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-br from-[#8a5be8] via-[#6d3fd0] to-[#3f1f96] px-[22px] py-5 text-white shadow-[0_18px_32px_-18px_rgba(63,31,150,0.7)]">
            <div className="absolute -top-[120px] -right-[90px] size-[260px] rounded-full bg-white/[0.09]" />
            <div className="absolute -right-10 -bottom-[130px] size-[200px] rounded-full bg-white/[0.07]" />
            <div className="relative flex items-start justify-between">
              <span className="truncate text-[15px] font-semibold">{main.name}</span>
              <Contactless />
            </div>
            {/* The gold chip */}
            <div className="relative h-[33px] w-11 rounded-[7px] bg-gradient-to-br from-[#f2d98a] via-[#d4ad4f] to-[#f0d48a] shadow-[inset_0_0_0_1px_rgba(120,84,20,0.35)]">
              <div className="absolute inset-x-0 inset-y-[9px] border-y border-[rgba(120,84,20,0.4)]" />
              <div className="absolute inset-x-[14px] inset-y-0 border-x border-[rgba(120,84,20,0.4)]" />
            </div>
            <div className="relative text-[17px] tracking-[0.18em] opacity-90" aria-hidden>
              •••• •••• •••• ••••
            </div>
            <div className="relative flex items-end justify-between">
              <div>
                <p className="text-[11px] tracking-[0.1em] uppercase opacity-75">Balance</p>
                <p className="mt-0.5 text-2xl font-semibold tracking-[-0.01em] tabular-nums">
                  {formatMoney(main.currentBalance)}
                </p>
              </div>
              <span className="text-xs tracking-[0.1em] uppercase opacity-80">
                {accountTypes[main.type].label}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <Link
          to="/accounts"
          className="grid aspect-[1.586] place-items-center rounded-[18px] border-2 border-dashed border-border text-muted-foreground no-underline hover:border-primary/40"
        >
          <span className="flex flex-col items-center gap-2">
            <CreditCard size={28} aria-hidden />
            Add your first account
          </span>
        </Link>
      )}

      <div className="flex items-center justify-between border-b border-border pb-3.5">
        <span className="text-[17px] font-medium">Net worth</span>
        <span className="text-xl font-semibold tabular-nums">
          {formatMoney(netWorth(accounts))}
        </span>
      </div>
      <div className="flex flex-col gap-3">
        {groups.map((g) => (
          <div key={g.type} className="flex justify-between">
            <span>{g.label}</span>
            <span
              className={Number(g.total) < 0 ? 'text-destructive tabular-nums' : 'tabular-nums'}
            >
              {formatMoney(g.total)}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

export default AccountsCard

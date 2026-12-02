import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { CreditCard, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { accountTypes } from '../../lib/accountTypes'
import { formatMoney } from '../../lib/money'
import { accountGroups, cardOrder, netWorth } from '../../lib/overview'
import type { Account, AccountType } from '../../lib/types'

// A shade of Nayad purple per account type: the card itself, and the light
// tint it takes when peeking out behind the card in front
const CARD_STYLE: Record<AccountType, { front: string; behind: string }> = {
  CHEQUING: {
    front: 'from-[#8a5be8] via-[#6d3fd0] to-[#3f1f96] text-white',
    behind: 'from-[#d9cff7] to-[#b8a6ee]',
  },
  SAVINGS: {
    front: 'from-[#6b63f0] via-[#4a3fc9] to-[#231b78] text-white',
    behind: 'from-[#d3d0fb] to-[#aca6f0]',
  },
  INVESTMENT: {
    front: 'from-[#a45fd6] via-[#7a2fae] to-[#43165f] text-white',
    behind: 'from-[#e6d3f3] to-[#c9a6e3]',
  },
  CASH: {
    front: 'from-[#f3eeff] via-[#ddd2fa] to-[#bfaef0] text-[#2a1d4f]',
    behind: 'from-[#f3eeff] to-[#e2d9fb]',
  },
  CREDIT_CARD: {
    front: 'from-[#4b3270] via-[#2b1e42] to-[#140e22] text-white',
    behind: 'from-[#cbc3d8] to-[#9c90b3]',
  },
}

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

// Each account drawn as a bank card you can flip through (dots, a click on
// the card behind, or a swipe), with net worth and each type's total below
function AccountsCard({ accounts }: { accounts: Account[] }) {
  const cards = cardOrder(accounts)
  const groups = accountGroups(accounts)
  const [index, setIndex] = useState(0)
  // Which way the new card slides in (none until you first switch)
  const [direction, setDirection] = useState<'next' | 'back' | null>(null)
  const swipeStart = useRef<number | null>(null)

  // Stays in range if an account disappears
  const at = index < cards.length ? index : 0
  const main = cards[at]
  const several = cards.length > 1

  function show(next: number, way: 'next' | 'back') {
    setDirection(way)
    setIndex((next + cards.length) % cards.length)
  }

  // A sideways swipe of 40px or more flips the card (touch or mouse)
  function endSwipe(x: number) {
    if (swipeStart.current === null || !several) return
    const moved = x - swipeStart.current
    swipeStart.current = null
    if (moved <= -40) show(at + 1, 'next')
    else if (moved >= 40) show(at - 1, 'back')
  }

  return (
    <section className="flex flex-col gap-3.5 rounded-[22px] bg-card p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">My accounts</h2>
        <Link
          to="/accounts?open=new"
          className="inline-flex items-center gap-1.5 rounded-full bg-muted px-4 py-2 text-sm font-medium text-foreground no-underline hover:bg-accent"
        >
          <Plus size={15} aria-hidden /> Add account
        </Link>
      </div>

      {main ? (
        <div className="flex w-full max-w-[360px] flex-col gap-3">
          <div className="relative pb-[14px] pl-[14px]">
            {/* The next card peeking out behind; clicking it brings it forward */}
            {several && (
              <button
                type="button"
                onClick={() => show(at + 1, 'next')}
                aria-label={`Show ${cards[(at + 1) % cards.length].name}`}
                className={cn(
                  'absolute top-[14px] right-[14px] left-0 aspect-[1.586] cursor-pointer rounded-[18px] border-none bg-gradient-to-br p-0 hover:brightness-95',
                  CARD_STYLE[cards[(at + 1) % cards.length].type].behind,
                )}
              />
            )}
            <div
              key={main.id}
              aria-live="polite"
              onPointerDown={(e) => (swipeStart.current = e.clientX)}
              onPointerUp={(e) => endSwipe(e.clientX)}
              onPointerCancel={() => (swipeStart.current = null)}
              className={cn(
                'touch-pan-y select-none',
                direction && 'animate-in fade-in duration-300',
                direction === 'next' && 'slide-in-from-right-6',
                direction === 'back' && 'slide-in-from-left-6',
                'relative flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-[18px] bg-gradient-to-br px-[22px] py-5 shadow-[0_18px_32px_-18px_rgba(40,20,90,0.7)]',
                CARD_STYLE[main.type].front,
              )}
            >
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
          {/* One dot per account; the current one is a longer pill */}
          {several && (
            <div className="flex justify-center gap-1.5">
              {cards.map((card, i) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => show(i, i < at ? 'back' : 'next')}
                  aria-label={`Show ${card.name}`}
                  aria-current={i === at}
                  className={cn(
                    'h-2 cursor-pointer rounded-full border-none p-0 transition-all',
                    i === at ? 'w-5 bg-primary' : 'w-2 bg-[#d9cff7] hover:bg-[#b8a6ee]',
                  )}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <Link
          to="/accounts?open=new"
          className="grid aspect-[1.586] w-full max-w-[360px] place-items-center rounded-[18px] border-2 border-dashed border-border text-muted-foreground no-underline hover:border-primary/40"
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

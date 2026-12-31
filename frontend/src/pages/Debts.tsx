import { useEffect, useState } from 'react'
import { ChevronDown, CreditCard, HandCoins, Plus } from 'lucide-react'
import { useApiFetch } from '../lib/api'
import { useToast } from '../lib/toast'
import { cardOwed, debtTotals, percentPaid, sortLoans } from '../lib/debts'
import { today } from '../lib/dates'
import { formatMoney } from '../lib/money'
import type { Account, Category, Debt, IncomeSource, Transaction } from '../lib/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import PageHeader from '../components/PageHeader'
import DeleteModal from '../components/DeleteModal'
import { FormError } from '../components/form'
import { PageSpinner } from '../components/Spinner'
import ProgressBar from '../components/budgets/ProgressBar'
import ProgressRing from '../components/debts/ProgressRing'
import DebtFormModal, { type DebtValues } from '../components/debts/DebtFormModal'
import DebtDetailsModal from '../components/debts/DebtDetailsModal'
import MoneyBackModal, { type MoneyBackValues } from '../components/debts/MoneyBackModal'
import PaidOffModal from '../components/debts/PaidOffModal'
import DebtHistoryModal from '../components/debts/DebtHistoryModal'
import AccountFormModal, { type AccountValues } from '../components/accounts/AccountFormModal'
import TransactionFormModal, {
  type TransactionValues,
} from '../components/transactions/TransactionFormModal'

// How many repayments the details window shows
const RECENT = 5

type Loaded = {
  debts: Debt[]
  accounts: Account[]
  categories: Category[]
  sources: IncomeSource[]
}

// Which popup is open. The details window stays open under the others.
type Open = { kind: 'debt'; id: string } | { kind: 'card'; id: string } | { kind: 'add' } | null

const rowList = 'overflow-hidden rounded-[20px] border border-border bg-card'
const row =
  'grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t border-border bg-transparent px-[22px] py-3.5 text-left first:border-t-0 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'

// A list with a heading you can click to fold it away, so long lists don't
// get in the way. Shows how many it holds while folded.
function Section({
  title,
  count,
  startClosed = false,
  children,
}: {
  title: string
  count: number
  startClosed?: boolean
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(!startClosed)
  const id = `debts-${title.toLowerCase().replace(/\W+/g, '-')}`
  return (
    <section>
      <h2 className="mt-8 mb-4">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((o) => !o)}
          className="-mx-1.5 flex cursor-pointer items-center gap-2 rounded-[10px] border-none bg-transparent px-1.5 py-0.5 text-2xl font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {title}
          <span className="text-base font-normal text-muted-foreground tabular-nums">{count}</span>
          <ChevronDown
            size={22}
            aria-hidden
            className={cn(
              'text-muted-foreground transition-transform motion-reduce:transition-none',
              !open && '-rotate-90',
            )}
          />
        </button>
      </h2>
      <div id={id} hidden={!open}>
        {children}
      </div>
    </section>
  )
}

function Debts() {
  const apiFetch = useApiFetch()
  const toast = useToast()
  const [data, setData] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [open, setOpen] = useState<Open>(null)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [recording, setRecording] = useState(false)
  const [celebrating, setCelebrating] = useState<Debt | null>(null) // just paid off
  const [showHistory, setShowHistory] = useState(false)
  // The open debt's latest repayments, stored with the debt they're for
  const [recent, setRecent] = useState<{ id: string; list: Transaction[] } | null>(null)
  const [recentVersion, setRecentVersion] = useState(0)

  useEffect(() => {
    Promise.all([
      apiFetch<Debt[]>('/api/debts?includeArchived=true'),
      apiFetch<Account[]>('/api/accounts?includeArchived=true'),
      apiFetch<Category[]>('/api/categories?includeArchived=true'),
      apiFetch<IncomeSource[]>('/api/income-sources?includeArchived=true'),
    ])
      .then(([debts, accounts, categories, sources]) =>
        setData({ debts, accounts, categories, sources }),
      )
      .catch((err: Error) => setLoadError(err.message))
  }, [apiFetch])

  const openDebtId = open?.kind === 'debt' ? open.id : null
  useEffect(() => {
    if (!openDebtId) return
    let stale = false // ignore the answer if another debt is opened first
    apiFetch<Transaction[]>(`/api/transactions?debtId=${openDebtId}&limit=${RECENT}`)
      // The money going out isn't a repayment, so it's left out of the list
      .then(
        (list) =>
          !stale && setRecent({ id: openDebtId, list: list.filter((t) => t.type !== 'LEND_OUT') }),
      )
      .catch(() => !stale && setRecent({ id: openDebtId, list: [] }))
    return () => {
      stale = true
    }
  }, [apiFetch, openDebtId, recentVersion])

  const debts = data?.debts ?? []
  const active = debts.filter((d) => d.archivedAt === null)
  // Debts that reach $0 leave the page by themselves, into the history
  const owing = active.filter((d) => Number(d.left) > 0)
  const paidOff = active.filter((d) => Number(d.left) === 0)
  const loans = sortLoans(
    owing.filter((d) => d.direction === 'OWED_BY_ME'),
    today(),
  )
  const lent = owing.filter((d) => d.direction === 'OWED_TO_ME')
  const archived = debts.filter((d) => d.archivedAt !== null)
  const history = [...paidOff, ...archived]
  const cards = (data?.accounts ?? []).filter(
    (a) => a.type === 'CREDIT_CARD' && a.archivedAt === null,
  )
  const totals = debtTotals(active, cards)
  const openDebt = openDebtId ? debts.find((d) => d.id === openDebtId) : undefined
  const openCard = open?.kind === 'card' ? cards.find((c) => c.id === open.id) : undefined

  // Puts a debt the server sent back into the list
  function replace(debt: Debt) {
    setData((d) => d && { ...d, debts: d.debts.map((x) => (x.id === debt.id ? debt : x)) })
  }

  // After a payment: if it cleared the debt, close its window and celebrate
  function celebrateIfPaidOff(before: Debt | undefined, after: Debt | undefined) {
    if (!before || !after || Number(before.left) === 0 || Number(after.left) > 0) return
    setOpen(null)
    setCelebrating(after)
  }

  // Each returns an error message to show, or null if it worked
  async function addDebt(values: DebtValues) {
    try {
      const created = await apiFetch<Debt>('/api/debts', {
        method: 'POST',
        body: JSON.stringify(values),
      })
      setData((d) => d && { ...d, debts: [...d.debts, created] })
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  async function saveDebt(values: Partial<DebtValues> & { archived?: boolean }) {
    try {
      replace(
        await apiFetch<Debt>(`/api/debts/${openDebtId}`, {
          method: 'PATCH',
          body: JSON.stringify(values),
        }),
      )
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  // Saves changes to the open credit card (e.g. its limit)
  async function saveCard(values: AccountValues) {
    try {
      const updated = await apiFetch<Account>(`/api/accounts/${openCard?.id}`, {
        method: 'PATCH',
        body: JSON.stringify(values),
      })
      setData(
        (d) => d && { ...d, accounts: d.accounts.map((a) => (a.id === updated.id ? updated : a)) },
      )
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  async function deleteDebt() {
    try {
      await apiFetch(`/api/debts/${openDebtId}`, { method: 'DELETE' })
      setData((d) => d && { ...d, debts: d.debts.filter((x) => x.id !== openDebtId) })
      setEditing(false)
      setOpen(null)
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  // Saves a repayment linked to the open debt, then reloads the debt so
  // what's left updates
  async function recordRepayment(values: TransactionValues) {
    try {
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({ ...values, debtId: openDebtId }),
      })
      const fresh = await apiFetch<Debt[]>('/api/debts?includeArchived=true')
      setData((d) => d && { ...d, debts: fresh })
      setRecentVersion((v) => v + 1)
      celebrateIfPaidOff(
        openDebt,
        fresh.find((d) => d.id === openDebtId),
      )
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  // Lent money coming back into an account (not income: it was already yours)
  async function recordMoneyBack(values: MoneyBackValues) {
    try {
      const updated = await apiFetch<Debt>(`/api/debts/${openDebtId}/money-back`, {
        method: 'POST',
        body: JSON.stringify(values),
      })
      replace(updated)
      setRecentVersion((v) => v + 1)
      celebrateIfPaidOff(openDebt, updated)
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  // A repayment on money you owe opens as an expense in a debt category
  function repaymentPreset() {
    const category = (data?.categories ?? []).find(
      (c) => c.archivedAt === null && c.group === 'DEBT',
    )
    return {
      title: 'Record repayment',
      type: 'EXPENSE' as const,
      categoryId: category?.id,
      debtId: openDebtId ?? undefined,
    }
  }

  return (
    <div>
      <PageHeader title="Debts & Loans">
        <Button type="button" onClick={() => setOpen({ kind: 'add' })}>
          <Plus size={18} /> Add debt
        </Button>
      </PageHeader>

      {loadError ? (
        <FormError>{loadError}</FormError>
      ) : !data ? (
        <PageSpinner />
      ) : (
        <>
          <section className="rounded-[20px] border border-border bg-card p-7 max-sm:p-5">
            <h2 className="flex items-center gap-2.5 text-lg font-semibold">
              <HandCoins size={20} className="text-primary" aria-hidden /> You owe
            </h2>
            <p className="mt-3 text-[clamp(34px,5vw,46px)] font-semibold tracking-tight tabular-nums">
              {formatMoney(totals.owed)}
            </p>
            <p className="text-muted-foreground">{formatMoney(totals.paidOff)} paid off so far</p>
            <ProgressBar percent={totals.percent} className="mt-5 h-2.5" />
          </section>

          {debts.length === 0 && cards.length === 0 && (
            <p className="mt-8 rounded-[14px] border border-dashed border-border px-6 py-10 text-center text-muted-foreground">
              No debts yet. Add a loan, or money someone owes you.
            </p>
          )}

          {loans.length > 0 && (
            <Section title="Loans" count={loans.length}>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-5">
                {loans.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setOpen({ kind: 'debt', id: d.id })}
                    className="flex cursor-pointer flex-col items-center gap-2.5 rounded-[20px] border border-border bg-card p-6 text-center transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <ProgressRing percent={percentPaid(d)} label={`${percentPaid(d)}% paid off`} />
                    <span>
                      <span className="block font-semibold">{d.name}</span>
                      {d.counterparty && (
                        <span className="text-sm text-muted-foreground">{d.counterparty}</span>
                      )}
                    </span>
                    <span className="text-2xl leading-tight font-semibold tracking-[-0.01em] tabular-nums">
                      {formatMoney(d.left)}
                    </span>
                  </button>
                ))}
              </div>
            </Section>
          )}

          {cards.length > 0 && (
            <Section title="Credit cards" count={cards.length}>
              <div className={rowList}>
                {cards.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={row}
                    onClick={() => setOpen({ kind: 'card', id: c.id })}
                  >
                    <span className="flex items-center gap-3">
                      <CreditCard size={18} className="text-muted-foreground" aria-hidden />
                      <span className="font-medium">{c.name}</span>
                    </span>
                    <span className="font-semibold tabular-nums">{formatMoney(cardOwed(c))}</span>
                  </button>
                ))}
              </div>
            </Section>
          )}

          {lent.length > 0 && (
            <Section title="Owed to you" count={lent.length}>
              <div className={rowList}>
                {lent.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className={row}
                    onClick={() => setOpen({ kind: 'debt', id: d.id })}
                  >
                    <span>
                      <span className="block font-medium">{d.name}</span>
                      {d.counterparty && (
                        <span className="text-[13px] text-muted-foreground">{d.counterparty}</span>
                      )}
                    </span>
                    <span className="font-semibold tabular-nums">{formatMoney(d.left)}</span>
                    <div className="col-span-2 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-(--green)"
                        style={{ width: `${percentPaid(d)}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </Section>
          )}

          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              className="mx-auto mt-9 block cursor-pointer rounded-[10px] border-none bg-transparent px-3.5 py-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
              View paid off and archived ({history.length})
            </button>
          )}
        </>
      )}

      {showHistory && (
        <DebtHistoryModal
          debts={history}
          onClose={() => setShowHistory(false)}
          onOpen={(id) => {
            setShowHistory(false)
            setOpen({ kind: 'debt', id })
          }}
        />
      )}
      {celebrating && <PaidOffModal debt={celebrating} onClose={() => setCelebrating(null)} />}

      {open?.kind === 'add' && (
        <DebtFormModal
          accounts={data?.accounts ?? []}
          onClose={() => setOpen(null)}
          onSubmit={addDebt}
        />
      )}

      {(openDebt || openCard) && (
        <DebtDetailsModal
          item={openCard ? { kind: 'card', card: openCard } : { kind: 'debt', debt: openDebt! }}
          repayments={recent?.id === openDebtId ? recent.list : null}
          onClose={() => setOpen(null)}
          onRecord={() => setRecording(true)}
          onEdit={() => setEditing(true)}
          onToggleArchive={async () => {
            const problem = await saveDebt({ archived: openDebt?.archivedAt === null })
            if (problem)
              toast({ title: "Couldn't update that debt", message: problem, tone: 'error' })
          }}
          onDelete={() => setDeleting(true)}
        />
      )}

      {editing && openDebt && (
        <DebtFormModal
          debt={openDebt}
          accounts={data?.accounts ?? []}
          onClose={() => setEditing(false)}
          onSubmit={saveDebt}
        />
      )}
      {editing && openCard && (
        <AccountFormModal
          account={openCard}
          onClose={() => setEditing(false)}
          onSubmit={saveCard}
        />
      )}
      {deleting && openDebt && (
        <DeleteModal
          name={openDebt.name}
          kindLabel="debt"
          onClose={() => setDeleting(false)}
          onDelete={deleteDebt}
          onArchive={async () => {
            await saveDebt({ archived: true })
          }}
        />
      )}
      {recording && openDebt?.direction === 'OWED_TO_ME' && data && (
        <MoneyBackModal
          debt={openDebt}
          accounts={data.accounts}
          onClose={() => setRecording(false)}
          onSubmit={recordMoneyBack}
        />
      )}
      {recording && openDebt?.direction === 'OWED_BY_ME' && data && (
        <TransactionFormModal
          accounts={data.accounts}
          categories={data.categories}
          sources={data.sources}
          preset={repaymentPreset()}
          onClose={() => setRecording(false)}
          onSubmit={recordRepayment}
        />
      )}
    </div>
  )
}

export default Debts

import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import { useApiFetch } from '../lib/api'
import type { Account, AccountType, Transaction } from '../lib/types'
import { accountTypes } from '../lib/accountTypes'
import { today } from '../lib/dates'
import DeleteModal from '../components/DeleteModal'
import PageHeader from '../components/PageHeader'
import AccountDetails from '../components/accounts/AccountDetails'
import AccountFormModal, { type AccountValues } from '../components/accounts/AccountFormModal'
import AccountList from '../components/accounts/AccountList'
import ReconcileModal from '../components/accounts/ReconcileModal'
import { RECENT_MAX } from '../components/accounts/RecentTransactions'
import type { TypeFilter } from '../components/accounts/AccountFilters'
import { Button } from '@/components/ui/button'
import { FormError } from '../components/form'
import { PageSpinner } from '../components/Spinner'

const TYPE_ORDER = Object.keys(accountTypes) as AccountType[]

// A dashed box with a short message
const emptyBox =
  'rounded-[14px] border border-dashed border-border px-6 py-10 text-center text-muted-foreground'

function Accounts() {
  const apiFetch = useApiFetch()
  const navigate = useNavigate()
  const { id } = useParams() // the selected account comes from the URL
  const [accounts, setAccounts] = useState<Account[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  // ?open=new (e.g. from the Overview) opens the add form straight away
  const [params, setParams] = useSearchParams()
  const [adding, setAdding] = useState(params.get('open') === 'new')
  // ...then leaves the address, so a refresh doesn't open it again
  useEffect(() => {
    if (params.has('open')) setParams({}, { replace: true })
  }, [params, setParams])
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reconciling, setReconciling] = useState(false)
  // Bumped after reconciling, so the recent list loads again with the adjustment
  const [recentVersion, setRecentVersion] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL')

  useEffect(() => {
    apiFetch<Account[]>('/api/accounts?includeArchived=true')
      .then(setAccounts)
      .catch((err: Error) => setLoadError(err.message))
  }, [apiFetch])

  // The selected account's latest transactions (up to 50, in one request),
  // stored with the account they're for so switching accounts never shows the
  // previous one's list
  const [recent, setRecent] = useState<{ accountId: string; transactions: Transaction[] } | null>(
    null,
  )

  useEffect(() => {
    if (!id) return
    let stale = false // ignore the answer if another account is chosen first
    apiFetch<Transaction[]>(`/api/transactions?accountId=${id}&limit=${RECENT_MAX}`)
      .then((transactions) => !stale && setRecent({ accountId: id, transactions }))
      .catch(() => !stale && setRecent({ accountId: id, transactions: [] }))
    return () => {
      stale = true
    }
  }, [apiFetch, id, recentVersion])

  // Saves a new account and opens it; returns an error message if it fails
  async function addAccount(values: AccountValues) {
    try {
      const created = await apiFetch<Account>('/api/accounts', {
        method: 'POST',
        body: JSON.stringify(values),
      })
      setAccounts((list) => [...(list ?? []), created])
      navigate(`/accounts/${created.id}`)
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  // Saves changes to the selected account; returns an error message if it fails
  async function saveAccount(values: Partial<AccountValues> & { archived?: boolean }) {
    try {
      const updated = await apiFetch<Account>(`/api/accounts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(values),
      })
      setAccounts((list) => (list ?? []).map((a) => (a.id === updated.id ? updated : a)))
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  // Records an adjustment so the balance matches the bank; returns an error message if it fails
  async function reconcileAccount(actualBalance: string) {
    try {
      const { account } = await apiFetch<{ adjustment: string; account: Account }>(
        `/api/accounts/${id}/reconcile`,
        { method: 'POST', body: JSON.stringify({ actualBalance, date: today() }) },
      )
      setAccounts((list) => (list ?? []).map((a) => (a.id === account.id ? account : a)))
      setRecentVersion((v) => v + 1)
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  async function setArchived(archived: boolean) {
    setActionError(null)
    const problem = await saveAccount({ archived })
    if (problem) setActionError(problem)
  }

  // Deletes the selected account; returns the reason if the server refuses
  async function deleteAccount() {
    try {
      await apiFetch(`/api/accounts/${id}`, { method: 'DELETE' })
      navigate('/accounts')
      setAccounts((list) => (list ?? []).filter((a) => a.id !== id))
      return null
    } catch (err) {
      return (err as Error).message
    }
  }

  function clearFilters() {
    setSearch('')
    setTypeFilter('ALL')
  }

  // Worked out on each render from what's already loaded, so no extra API calls
  const all = accounts ?? []
  const selected = all.find((a) => a.id === id)
  const query = search.trim().toLowerCase()
  const matching = all
    .filter(
      (a) =>
        a.name.toLowerCase().includes(query) && (typeFilter === 'ALL' || a.type === typeFilter),
    )
    .sort(
      (a, b) =>
        TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || a.name.localeCompare(b.name),
    )
  const filtering = query !== '' || typeFilter !== 'ALL'

  return (
    <div>
      <PageHeader title="Accounts">
        <Button
          type="button"

          onClick={() => setAdding(true)}
        >
          <Plus size={18} /> Add account
        </Button>
      </PageHeader>

      {loadError ? (
        <FormError>{loadError}</FormError>
      ) : !accounts ? (
        <PageSpinner />
      ) : all.length === 0 ? (
        <p className={emptyBox}>No accounts yet. Add your first one to start tracking.</p>
      ) : (
        // List on the left, selected account on the right. Too narrow for both:
        // show the list, or the account once one is selected.
        <div className="grid grid-cols-[minmax(280px,360px)_minmax(0,1fr)] items-start gap-5 max-[980px]:grid-cols-1">
          <AccountList
            active={matching.filter((a) => a.archivedAt === null)}
            archived={matching.filter((a) => a.archivedAt !== null)}
            filtering={filtering}
            selectedId={id}
            search={search}
            type={typeFilter}
            onSearchChange={setSearch}
            onTypeChange={setTypeFilter}
            onClear={clearFilters}
            hideOnNarrow={!!id}
          />
          <div className={id ? undefined : 'max-[980px]:hidden'}>
            {actionError && <FormError role="alert">{actionError}</FormError>}
            {selected ? (
              <AccountDetails
                account={selected}
                onEdit={() => setEditing(true)}
                onToggleArchive={() => setArchived(selected.archivedAt === null)}
                onDelete={() => setDeleting(true)}
                onReconcile={() => setReconciling(true)}
                recent={recent?.accountId === selected.id ? recent.transactions : null}
              />
            ) : (
              <p className={emptyBox}>
                {id ? 'Account not found.' : 'Select an account to see its details.'}
              </p>
            )}
          </div>
        </div>
      )}

      {adding && <AccountFormModal onClose={() => setAdding(false)} onSubmit={addAccount} />}
      {deleting && selected && (
        <DeleteModal
          name={selected.name}
          kindLabel="account"
          onClose={() => setDeleting(false)}
          onDelete={deleteAccount}
          onArchive={() => setArchived(true)}
        />
      )}
      {reconciling && selected && (
        <ReconcileModal
          account={selected}
          onClose={() => setReconciling(false)}
          onSubmit={reconcileAccount}
        />
      )}
      {editing && selected && (
        <AccountFormModal
          account={selected}
          onClose={() => setEditing(false)}
          onSubmit={saveAccount}
        />
      )}
    </div>
  )
}

export default Accounts

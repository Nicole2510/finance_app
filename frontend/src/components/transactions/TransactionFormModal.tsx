import { useState } from 'react'
import { ArrowLeftRight, Trash2 } from 'lucide-react'
import Modal from '../Modal'
import DatePicker from '../DatePicker'
import { categoriesFor } from '../../lib/categories'
import { formatDate, today } from '../../lib/dates'
import type { Account, Category, Debt, EntryType, IncomeSource, Transaction } from '../../lib/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import CategoryPicker from '../CategoryPicker'
import ListPicker from '../ListPicker'
import { Field, FieldLabel, FormActions, FormError, Input } from '../form'

// What the API expects: income or an expense, or a transfer
export type TransactionValues = EntryValues | TransferValues

type EntryValues = {
  type: EntryType
  amount: string
  date: string
  accountId: string
  categoryId: string
  incomeSourceId: string | null
  debtId: string | null // the loan this repays
  notes: string | null
}

// Money moved from one of your accounts (accountId) to another (toAccountId)
type TransferValues = {
  type: 'TRANSFER'
  amount: string
  date: string
  accountId: string
  toAccountId: string
  notes: string | null
}

type FormType = EntryType | 'TRANSFER'

const TYPE_LABEL: Record<FormType, string> = {
  EXPENSE: 'Expense',
  INCOME: 'Income',
  TRANSFER: 'Transfer',
}

type Props = {
  transaction?: Transaction // the transaction to edit; left out when adding
  accounts: Account[]
  categories: Category[]
  sources: IncomeSource[]
  debts?: Debt[] // loans an expense can repay
  onClose: () => void
  // Returns an error message to show, or null if it saved
  onSubmit: (values: TransactionValues) => Promise<string | null>
  onDelete?: () => void // only when editing; the page asks to confirm
  // Opens a new transaction already set up, e.g. a debt repayment: the type is
  // fixed (no Expense / Income switch) and the category picked if it exists
  // (and, for a repayment, the loan it repays, which then isn't shown)
  preset?: { title: string; type: EntryType; categoryId?: string; debtId?: string }
}

// Add / edit transaction popup
function TransactionFormModal({
  transaction: t,
  accounts,
  categories,
  sources,
  debts = [],
  onClose,
  onSubmit,
  onDelete,
  preset,
}: Props) {
  // Archived records are only offered if this transaction already uses them
  const usableAccounts = accounts.filter(
    (a) => a.archivedAt === null || a.id === t?.account.id || a.id === t?.toAccount?.id,
  )
  const usableSources = sources
    .filter((s) => s.archivedAt === null || s.id === t?.incomeSource?.id)
    .sort((a, b) => a.name.localeCompare(b.name))

  const [type, setType] = useState<FormType>(
    // Never opens adjustments or lending
    preset?.type ?? (t?.type === 'INCOME' || t?.type === 'TRANSFER' ? t.type : 'EXPENSE'),
  )
  // The type the chosen category belongs to: the last of Expense or Income picked
  const [entryType, setEntryType] = useState<EntryType>(type === 'INCOME' ? 'INCOME' : 'EXPENSE')
  const [amount, setAmount] = useState(t?.amount ?? '')
  const [date, setDate] = useState(t?.date ?? today())
  const [accountId, setAccountId] = useState(t?.account.id ?? usableAccounts[0]?.id ?? '')
  // Where a transfer goes: at first a savings account if there is one
  const [toAccountId, setToAccountId] = useState(() => {
    if (t?.toAccount) return t.toAccount.id
    const others = usableAccounts.filter((a) => a.id !== accountId)
    return (others.find((a) => a.type === 'SAVINGS') ?? others[0])?.id ?? ''
  })
  const sameAccount = type === 'TRANSFER' && accountId === toAccountId
  const [categoryId, setCategoryId] = useState(
    t?.category?.id ??
      preset?.categoryId ??
      categoriesFor(preset?.type ?? 'EXPENSE', categories)[0]?.id ??
      '',
  )
  // The category last chosen for each type, so switching Expense → Income →
  // Expense brings back what you had instead of a different category
  const [chosenByType, setChosenByType] = useState<Partial<Record<EntryType, string>>>({})
  const [sourceId, setSourceId] = useState(t?.incomeSource?.id ?? '')
  const [debtId, setDebtId] = useState(t?.debt?.id ?? preset?.debtId ?? '')
  // Loans you owe (archived ones only if this transaction already repays it)
  const usableLoans = debts
    .filter((d) => d.direction === 'OWED_BY_ME' && (d.archivedAt === null || d.id === t?.debt?.id))
    .sort((a, b) => a.name.localeCompare(b.name))
  const [notes, setNotes] = useState(t?.notes ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const categoryOptions = categoriesFor(entryType, categories, t?.category?.id)
  const account = accounts.find((a) => a.id === accountId)
  const accountOptions = usableAccounts.map((a) => ({ value: a.id, label: a.name }))

  // Switching between Expense and Income: remember this type's category, then
  // restore the other type's (or pick its first category the first time).
  // Transfers have no category, so the last one shown is kept for coming back.
  function changeType(next: FormType) {
    if (next === type) return
    setType(next)
    if (next === 'TRANSFER' || next === entryType) return
    const chosen = { ...chosenByType, [entryType]: categoryId }
    setChosenByType(chosen)
    setEntryType(next)

    const options = categoriesFor(next, categories, t?.category?.id)
    const previous = chosen[next]
    setCategoryId(
      previous && options.some((c) => c.id === previous) ? previous : (options[0]?.id ?? ''),
    )
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const problem = await onSubmit(
      type === 'TRANSFER'
        ? {
            type,
            amount: amount.trim(),
            date,
            accountId,
            toAccountId,
            notes: notes.trim() || null,
          }
        : {
            type,
            amount: amount.trim(),
            date,
            accountId,
            categoryId,
            incomeSourceId: type === 'INCOME' && sourceId ? sourceId : null,
            // Expenses can repay a loan. Income keeps any link it already had (e.g.
            // a loan's money arriving).
            debtId: type === 'EXPENSE' ? debtId || null : (t?.debt?.id ?? null),
            notes: notes.trim() || null,
          },
    )
    setSaving(false)
    if (problem) setError(problem)
    else onClose()
  }

  if (usableAccounts.length === 0) {
    return (
      <Modal title="Add transaction" onClose={onClose}>
        <p className="text-muted-foreground">
          Add an account first, so there's somewhere for the money to go.
        </p>
      </Modal>
    )
  }

  return (
    <Modal
      title={t ? 'Edit transaction' : (preset?.title ?? 'Add transaction')}
      badge={
        t && (
          <p
            className={cn(
              '-mt-2 mb-4 inline-block rounded-full px-3 py-1 text-[13px] font-medium text-foreground/80',
              type === 'EXPENSE' ? 'bg-muted' : 'bg-[#e8e7f0]',
            )}
          >
            {TYPE_LABEL[type]}
          </p>
        )
      }
      onClose={onClose}
    >
      <form onSubmit={submit}>
        {/* Only new transactions choose a type; a saved one shows it in the header */}
        {!t && !preset && (
          // Expense / Income / Transfer switch
          <div
            className="mb-5 grid grid-cols-3 gap-1 rounded-[10px] bg-muted p-1"
            role="radiogroup"
            aria-label="Type"
          >
            {(['EXPENSE', 'INCOME', 'TRANSFER'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={type === option}
                className={cn(
                  'cursor-pointer rounded-lg border-none bg-transparent px-3 py-[9px] font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                  type === option &&
                    'bg-card text-foreground shadow-[0_1px_3px_rgba(30,27,46,0.12)]',
                )}
                onClick={() => changeType(option)}
              >
                {TYPE_LABEL[option]}
              </button>
            ))}
          </div>
        )}

        <Field>
          <FieldLabel>Amount</FieldLabel>
          <Input
            value={amount}
            inputMode="decimal"
            placeholder="0.00"
            autoFocus
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>

        <Field as="div">
          <FieldLabel>Date</FieldLabel>
          <DatePicker value={date} max={today()} onChange={setDate} />
          {account && date < account.openingDate && (
            <span className="text-[13px] text-muted-foreground">
              Before this account's opening date ({formatDate(account.openingDate)}): kept as
              history, and doesn't change the balance.
            </span>
          )}
        </Field>

        {type === 'TRANSFER' ? (
          // From ⇄ To, side by side
          <Field as="div">
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div className="flex min-w-0 flex-col gap-1.5">
                <FieldLabel id="from-label">From</FieldLabel>
                <ListPicker
                  title="From"
                  labelId="from-label"
                  value={accountId}
                  options={accountOptions}
                  onChange={setAccountId}
                  placeholder="Choose an account"
                />
              </div>
              <button
                type="button"
                aria-label="Swap From and To"
                className="grid h-11 w-10 cursor-pointer place-items-center rounded-[10px] border-none bg-muted text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                onClick={() => {
                  setAccountId(toAccountId)
                  setToAccountId(accountId)
                }}
              >
                <ArrowLeftRight size={17} aria-hidden />
              </button>
              <div className="flex min-w-0 flex-col gap-1.5">
                <FieldLabel id="to-label">To</FieldLabel>
                <ListPicker
                  title="To"
                  labelId="to-label"
                  align="end"
                  value={toAccountId}
                  options={accountOptions}
                  onChange={setToAccountId}
                  placeholder="Choose an account"
                />
              </div>
            </div>
            {sameAccount && (
              <span role="alert" className="text-[13px] text-destructive">
                Choose two different accounts.
              </span>
            )}
          </Field>
        ) : (
          <>
            <Field as="div">
              <FieldLabel id="account-label">
                {type === 'INCOME' ? 'Paid into' : 'Paid from'}
              </FieldLabel>
              <ListPicker
                title={type === 'INCOME' ? 'Paid into' : 'Paid from'}
                labelId="account-label"
                value={accountId}
                options={accountOptions}
                onChange={setAccountId}
                placeholder="Choose an account"
              />
            </Field>

            <Field as="div">
              <FieldLabel id="category-label">Category</FieldLabel>
              {/* A floating card drawn by the app, so it stays inside the window */}
              <CategoryPicker
                categories={categoryOptions}
                value={categoryId}
                onChange={setCategoryId}
                labelId="category-label"
              />
            </Field>
          </>
        )}

        {type === 'INCOME' && (
          <Field as="div">
            <FieldLabel id="source-label">Income source (optional)</FieldLabel>
            <ListPicker
              title="Income source"
              labelId="source-label"
              value={sourceId}
              options={[
                { value: '', label: 'None' },
                ...usableSources.map((s) => ({ value: s.id, label: s.name })),
              ]}
              onChange={setSourceId}
            />
          </Field>
        )}

        {type === 'EXPENSE' && !preset?.debtId && usableLoans.length > 0 && (
          <Field as="div">
            <FieldLabel id="debt-label">Repays (optional)</FieldLabel>
            <ListPicker
              title="Repays"
              labelId="debt-label"
              value={debtId}
              options={[
                { value: '', label: 'None' },
                ...usableLoans.map((d) => ({
                  value: d.id,
                  label: d.counterparty ? `${d.name} · ${d.counterparty}` : d.name,
                })),
              ]}
              onChange={setDebtId}
            />
          </Field>
        )}

        <Field>
          <FieldLabel>Notes (optional)</FieldLabel>
          <Input
            value={notes}
            maxLength={200}
            placeholder="e.g. Weekly shop"
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>

        {error && <FormError role="alert">{error}</FormError>}

        <FormActions>
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="lg"
            disabled={
              !amount.trim() ||
              !accountId ||
              saving ||
              (type === 'TRANSFER' ? !toAccountId || sameAccount : !categoryId)
            }
          >
            {t ? 'Save changes' : (preset?.title ?? 'Add transaction')}
          </Button>
        </FormActions>

        {t && onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border-none bg-transparent p-2.5 font-medium text-destructive hover:bg-destructive/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Trash2 size={16} aria-hidden /> Delete transaction
          </button>
        )}
      </form>
    </Modal>
  )
}

export default TransactionFormModal

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import Modal from '../Modal'
import DatePicker from '../DatePicker'
import { today } from '../../lib/dates'
import type { Account, Debt, DebtDirection } from '../../lib/types'
import ListPicker from '../ListPicker'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel, FormActions, FormError, Input } from '../form'

// What the API expects. Optional fields are null when left blank.
export type DebtValues = {
  direction: DebtDirection
  name: string
  counterparty: string | null
  startAmount: string
  startDate: string
  interestRate: string | null
  minPayment: string | null
  dueDay: number | null
  accountId?: string | null // money you lend: the account it leaves (new debts only)
}

type Props = {
  debt?: Debt // the debt to edit; left out when adding
  accounts: Account[] // for where lent money comes from
  onClose: () => void
  // Returns an error message to show, or null if it saved
  onSubmit: (values: DebtValues) => Promise<string | null>
  onDelete?: () => void // only when editing; the page asks to confirm
}

const DIRECTIONS: { value: DebtDirection; label: string }[] = [
  { value: 'OWED_BY_ME', label: 'I owe money' },
  { value: 'OWED_TO_ME', label: 'Someone owes me' },
]

// "6.90" → "6.9", so editing shows what was typed
const trimZeros = (value: string | null) => (value ? String(Number(value)) : '')

// Add / edit debt popup
function DebtFormModal({ debt, accounts, onClose, onSubmit, onDelete }: Props) {
  const usableAccounts = accounts.filter((a) => a.archivedAt === null)
  const [direction, setDirection] = useState<DebtDirection>(debt?.direction ?? 'OWED_BY_ME')
  const [name, setName] = useState(debt?.name ?? '')
  const [counterparty, setCounterparty] = useState(debt?.counterparty ?? '')
  const [startAmount, setStartAmount] = useState(debt ? trimZeros(debt.startAmount) : '')
  const [startDate, setStartDate] = useState(debt?.startDate ?? today())
  const [interestRate, setInterestRate] = useState(trimZeros(debt?.interestRate ?? null))
  const [minPayment, setMinPayment] = useState(trimZeros(debt?.minPayment ?? null))
  const [dueDay, setDueDay] = useState(debt?.dueDay ? String(debt.dueDay) : '')
  // '' means it didn't come from an account (e.g. an old debt)
  const [accountId, setAccountId] = useState(usableAccounts[0]?.id ?? '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const owed = direction === 'OWED_BY_ME'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const problem = await onSubmit({
      direction,
      name: name.trim(),
      counterparty: counterparty.trim() || null,
      startAmount: startAmount.trim(),
      startDate,
      // Only money you owe has interest, payments and a due day
      interestRate: (owed && interestRate.trim().replace(/%$/, '')) || null,
      minPayment: (owed && minPayment.trim()) || null,
      dueDay: owed && dueDay.trim() ? Number(dueDay) : null,
      // Only a new loan you give comes out of an account
      ...(!debt && !owed ? { accountId: accountId || null } : {}),
    })
    setSaving(false)
    if (problem) setError(problem)
    else onClose()
  }

  return (
    <Modal title={debt ? 'Edit debt' : 'Add debt'} onClose={onClose}>
      <form onSubmit={submit}>
        {/* Who owes whom. Fixed once saved, because repayments depend on it. */}
        {!debt && (
          <div
            className="mb-5 grid grid-cols-2 gap-1 rounded-[10px] bg-muted p-1"
            role="radiogroup"
            aria-label="Who owes"
          >
            {DIRECTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={direction === option.value}
                className={cn(
                  'cursor-pointer rounded-lg border-none bg-transparent px-3 py-[9px] font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                  direction === option.value &&
                    'bg-card text-foreground shadow-[0_1px_3px_rgba(30,27,46,0.12)]',
                )}
                onClick={() => setDirection(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}

        <Field>
          <FieldLabel>Name</FieldLabel>
          <Input
            value={name}
            maxLength={40}
            autoFocus
            placeholder={owed ? 'e.g. Car loan' : 'e.g. Lent for a trip'}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel>Who it's with (optional)</FieldLabel>
          <Input
            value={counterparty}
            maxLength={60}
            placeholder={owed ? 'e.g. a bank' : 'e.g. a friend'}
            onChange={(e) => setCounterparty(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-x-3 max-sm:grid-cols-1">
          <Field>
            <FieldLabel>{owed ? 'Amount borrowed' : 'Amount lent'}</FieldLabel>
            <Input
              value={startAmount}
              inputMode="decimal"
              placeholder="0.00"
              onChange={(e) => setStartAmount(e.target.value)}
            />
          </Field>
          <Field as="div">
            <FieldLabel>Start date</FieldLabel>
            <DatePicker value={startDate} max={today()} onChange={setStartDate} />
          </Field>

          {!owed && !debt && (
            <Field as="div" className="col-span-full">
              <FieldLabel id="lent-from-label">Paid from</FieldLabel>
              <ListPicker
                title="Paid from"
                labelId="lent-from-label"
                value={accountId}
                options={[
                  ...usableAccounts.map((a) => ({ value: a.id, label: a.name })),
                  { value: '', label: 'Not from an account' },
                ]}
                onChange={setAccountId}
              />
              <span className="text-[13px] text-muted-foreground">
                Taken out of this account. Not counted as spending.
              </span>
            </Field>
          )}

          {owed && (
            <>
              <Field>
                <FieldLabel>Interest rate (optional)</FieldLabel>
                <Input
                  value={interestRate}
                  inputMode="decimal"
                  placeholder="e.g. 6.9%"
                  onChange={(e) => setInterestRate(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>Monthly payment (optional)</FieldLabel>
                <Input
                  value={minPayment}
                  inputMode="decimal"
                  placeholder="0.00"
                  onChange={(e) => setMinPayment(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>Due day of the month (optional)</FieldLabel>
                <Input
                  value={dueDay}
                  inputMode="numeric"
                  placeholder="e.g. 15"
                  onChange={(e) => setDueDay(e.target.value.replace(/\D/g, '').slice(0, 2))}
                />
              </Field>
            </>
          )}
        </div>

        {error && <FormError role="alert">{error}</FormError>}

        <FormActions>
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            size="lg"
            disabled={!name.trim() || !startAmount.trim() || !startDate || saving}
          >
            {debt ? 'Save changes' : 'Add debt'}
          </Button>
        </FormActions>

        {debt && onDelete && (
          <button
            type="button"
            onClick={onDelete}
            className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border-none bg-transparent p-2.5 font-medium text-destructive hover:bg-destructive/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Trash2 size={16} aria-hidden /> Delete debt
          </button>
        )}
      </form>
    </Modal>
  )
}

export default DebtFormModal

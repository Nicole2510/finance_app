import { useState } from 'react'
import Modal from '../Modal'
import DatePicker from '../DatePicker'
import ListPicker from '../ListPicker'
import { today } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import type { Account, Debt } from '../../lib/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel, FormActions, FormError, Input } from '../form'

export type MoneyBackValues = { amount: string; date: string; accountId: string }

type Props = {
  debt: Debt
  accounts: Account[]
  onClose: () => void
  // Returns an error message to show, or null if it saved
  onSubmit: (values: MoneyBackValues) => Promise<string | null>
}

// Records lent money coming back. If it left from an account, asks whether
// it goes back into that one, or lets you choose another.
function MoneyBackModal({ debt, accounts, onClose, onSubmit }: Props) {
  const usable = accounts.filter((a) => a.archivedAt === null)
  const from = usable.find((a) => a.id === debt.fromAccountId)

  const [amount, setAmount] = useState(debt.left === '0.00' ? '' : String(Number(debt.left)))
  const [date, setDate] = useState(today())
  // Back into the account it came from, unless you choose another
  const [sameAccount, setSameAccount] = useState(from !== undefined)
  const [otherId, setOtherId] = useState(
    usable.find((a) => a.id !== from?.id)?.id ?? usable[0]?.id ?? '',
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const accountId = sameAccount && from ? from.id : otherId

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    const problem = await onSubmit({ amount: amount.trim(), date, accountId })
    setSaving(false)
    if (problem) setError(problem)
    else onClose()
  }

  if (usable.length === 0) {
    return (
      <Modal title="Record money back" onClose={onClose}>
        <p className="text-muted-foreground">
          Add an account first, so there's somewhere for the money to go.
        </p>
      </Modal>
    )
  }

  return (
    <Modal title="Record money back" onClose={onClose}>
      <form onSubmit={submit}>
        <Field>
          <FieldLabel>Amount</FieldLabel>
          <Input
            value={amount}
            inputMode="decimal"
            placeholder="0.00"
            autoFocus
            onChange={(e) => setAmount(e.target.value)}
          />
          <span className="text-[13px] text-muted-foreground">
            {formatMoney(debt.left)} still to get back
          </span>
        </Field>

        <Field as="div">
          <FieldLabel>Date</FieldLabel>
          <DatePicker value={date} max={today()} onChange={setDate} />
        </Field>

        {from && (
          <Field as="div">
            <FieldLabel id="same-account-label">
              Put it back into {from.name}, the account it came from?
            </FieldLabel>
            <div
              className="grid grid-cols-2 gap-1 rounded-[10px] bg-muted p-1"
              role="radiogroup"
              aria-labelledby="same-account-label"
            >
              {[
                { value: true, label: 'Yes' },
                { value: false, label: 'Choose another' },
              ].map((option) => (
                <button
                  key={option.label}
                  type="button"
                  role="radio"
                  aria-checked={sameAccount === option.value}
                  className={cn(
                    'cursor-pointer rounded-lg border-none bg-transparent px-3 py-[9px] font-medium text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                    sameAccount === option.value &&
                      'bg-card text-foreground shadow-[0_1px_3px_rgba(30,27,46,0.12)]',
                  )}
                  onClick={() => setSameAccount(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </Field>
        )}

        {(!from || !sameAccount) && (
          <Field as="div">
            <FieldLabel id="paid-into-label">Paid into</FieldLabel>
            <ListPicker
              title="Paid into"
              labelId="paid-into-label"
              value={otherId}
              options={usable.map((a) => ({ value: a.id, label: a.name }))}
              onChange={setOtherId}
            />
          </Field>
        )}

        {error && <FormError role="alert">{error}</FormError>}

        <FormActions>
          <Button type="button" variant="outline" size="lg" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" size="lg" disabled={!amount.trim() || !accountId || saving}>
            Record money back
          </Button>
        </FormActions>
      </form>
    </Modal>
  )
}

export default MoneyBackModal

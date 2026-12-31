import { useNavigate } from 'react-router'
import { Archive, ArchiveRestore, ArrowUpRight, Pencil, Plus, Trash2 } from 'lucide-react'
import ActionsMenu, { type MenuAction } from '../ActionsMenu'
import Modal from '../Modal'
import ProgressRing from './ProgressRing'
import { cardOwed, limitUsed, nextDueDate, percentPaid } from '../../lib/debts'
import { dayLabel, formatDate, today } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import type { Account, Debt, Transaction } from '../../lib/types'
import Spinner from '../Spinner'

type Props = {
  item: { kind: 'debt'; debt: Debt } | { kind: 'card'; card: Account }
  repayments: Transaction[] | null // null while loading; cards have none
  onClose: () => void
  onRecord: () => void
  onEdit: () => void
  onToggleArchive: () => void
  onDelete: () => void
}

// The amount, with a ring beside it and one short line under it
function Summary({ ring, amount, line }: { ring: React.ReactNode; amount: string; line: string }) {
  return (
    <div className="flex items-center gap-[18px]">
      {ring}
      <div>
        <p className="text-[32px] leading-tight font-semibold tracking-[-0.02em] tabular-nums">
          {amount}
        </p>
        <p className="text-sm text-muted-foreground">{line}</p>
      </div>
    </div>
  )
}

// What opens when you click a debt or a credit card on the Debts page
function DebtDetailsModal({
  item,
  repayments,
  onClose,
  onRecord,
  onEdit,
  onToggleArchive,
  onDelete,
}: Props) {
  const navigate = useNavigate()
  if (item.kind === 'card') {
    const { card } = item
    const used = limitUsed(card)
    return (
      <Modal
        title={card.name}
        actions={
          <ActionsMenu
            label="Card actions"
            opens="right"
            actions={[
              { label: 'Edit', icon: Pencil, onSelect: onEdit },
              {
                label: 'Open in Accounts',
                icon: ArrowUpRight,
                onSelect: () => navigate(`/accounts/${card.id}`),
              },
            ]}
          />
        }
        onClose={onClose}
      >
        <Summary
          ring={used !== null && <ProgressRing percent={used} label={`${used}% of limit used`} />}
          amount={formatMoney(cardOwed(card))}
          line={
            card.creditLimit ? `of ${formatMoney(card.creditLimit)} limit` : 'owed on this card'
          }
        />
      </Modal>
    )
  }

  const { debt } = item
  const lent = debt.direction === 'OWED_TO_ME'
  const percent = percentPaid(debt)
  const archived = debt.archivedAt !== null
  const actions: MenuAction[] = [
    { label: 'Edit', icon: Pencil, onSelect: onEdit },
    archived
      ? { label: 'Restore', icon: ArchiveRestore, onSelect: onToggleArchive }
      : { label: 'Archive', icon: Archive, onSelect: onToggleArchive },
    { label: 'Delete', icon: Trash2, danger: true, onSelect: onDelete },
  ]

  return (
    <Modal
      title={debt.name}
      // Who it's with, under the title
      badge={
        debt.counterparty && (
          <p className="-mt-3.5 mb-5 text-muted-foreground">{debt.counterparty}</p>
        )
      }
      actions={<ActionsMenu label="Debt actions" opens="right" actions={actions} />}
      onClose={onClose}
    >
      <Summary
        ring={
          <ProgressRing
            percent={percent}
            tone={lent ? 'green' : 'violet'}
            label={`${percent}% ${lent ? 'paid back' : 'paid off'}`}
          />
        }
        amount={formatMoney(debt.left)}
        line={`${lent ? 'to get back' : 'left to pay'} of ${formatMoney(debt.startAmount)}`}
      />

      {!lent && debt.dueDay && !archived && Number(debt.left) > 0 && (
        <p className="mt-4 flex justify-between rounded-[14px] bg-muted px-4 py-3 text-sm">
          <span className="text-muted-foreground">Next payment</span>
          <span className="font-medium">
            {debt.minPayment && `${formatMoney(debt.minPayment)} on `}
            {formatDate(nextDueDate(debt.dueDay, today()))}
          </span>
        </p>
      )}

      <div className="mt-5 mb-1 flex items-center justify-between">
        <h3 className="text-sm text-muted-foreground">{lent ? 'Money back' : 'Repayments'}</h3>
        {!archived && (
          <button
            type="button"
            onClick={onRecord}
            aria-label={lent ? 'Add money back' : 'Add a repayment'}
            className="-my-1.5 -mr-2 flex cursor-pointer items-center gap-1 rounded-lg border-none bg-transparent px-2 py-1.5 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Plus size={16} aria-hidden /> Add
          </button>
        )}
      </div>
      {repayments === null ? (
        <Spinner size="small" label="Loading repayments" className="py-3" />
      ) : repayments.length === 0 ? (
        <p className="py-3 text-center text-sm text-muted-foreground">None yet.</p>
      ) : (
        <ul>
          {repayments.map((t) => (
            <li
              key={t.id}
              className="flex justify-between border-t border-border py-2.5 text-sm first:border-t-0"
            >
              <span>{dayLabel(t.date)}</span>
              <span className="font-medium tabular-nums">{formatMoney(t.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

export default DebtDetailsModal

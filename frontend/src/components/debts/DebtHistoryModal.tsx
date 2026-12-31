import Modal from '../Modal'
import { formatMoney } from '../../lib/money'
import type { Debt } from '../../lib/types'
import { cn } from '@/lib/utils'

type Props = {
  debts: Debt[] // paid off and archived
  onOpen: (id: string) => void
  onClose: () => void
}

// "Nov 2026" from a date or timestamp
const monthYear = (value: string) =>
  new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('en-CA', {
    month: 'short',
    year: 'numeric',
  })

// Debts that are done with: paid off (by reaching $0) or archived. Kept off
// the page so it only shows what's still owed.
function DebtHistoryModal({ debts, onOpen, onClose }: Props) {
  return (
    <Modal title="Paid off and archived" onClose={onClose}>
      <ul>
        {debts.map((d) => {
          const archived = d.archivedAt !== null
          return (
            <li key={d.id} className="border-t border-border first:border-t-0">
              <button
                type="button"
                onClick={() => onOpen(d.id)}
                className="-mx-2 flex w-[calc(100%+16px)] cursor-pointer items-center justify-between gap-3 rounded-[10px] border-none bg-transparent px-2 py-3 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span>
                  <span className="block font-medium">{d.name}</span>
                  <span className="text-[13px] text-muted-foreground">
                    {d.counterparty && `${d.counterparty} · `}
                    {formatMoney(d.startAmount)}
                    {archived && ` · archived ${monthYear(d.archivedAt!)}`}
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium',
                    archived ? 'bg-muted text-muted-foreground' : 'bg-[#e5ebe2] text-(--green)',
                  )}
                >
                  {archived ? 'Archived' : 'Paid off'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </Modal>
  )
}

export default DebtHistoryModal

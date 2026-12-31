import { useEffect, useRef } from 'react'
import Modal from '../Modal'
import Confetti from './Confetti'
import { overHowLong } from '../../lib/debts'
import { today } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import type { Debt } from '../../lib/types'
import { Button } from '@/components/ui/button'

// The congratulations popup when a debt reaches $0, with confetti
function PaidOffModal({ debt, onClose }: { debt: Debt; onClose: () => void }) {
  // Opening a popup puts focus on its first button (the ✕), which draws a
  // ring around it. Put it on the message instead, which shows no ring and is
  // what a screen reader should read first. (Waits a moment, because the popup
  // opens after this runs.)
  const message = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const id = setTimeout(() => message.current?.focus())
    return () => clearTimeout(id)
  }, [])

  const lent = debt.direction === 'OWED_TO_ME'
  const howLong = overHowLong(debt.startDate, today())

  return (
    <Modal variant="compact" onClose={onClose}>
      <div ref={message} tabIndex={-1} className="pt-4 text-center outline-none">
        <p className="text-[56px] leading-none" aria-hidden>
          🎉
        </p>
        <h2 className="mt-4 mb-1.5 font-heading text-[26px] font-semibold">
          {lent ? `${debt.counterparty ?? 'They'} paid you back!` : `${debt.name} paid off!`}
        </h2>
        <p className="text-muted-foreground">
          {lent
            ? `All ${formatMoney(debt.startAmount)} is back, ${howLong}.`
            : `You paid ${formatMoney(debt.repaid)} ${howLong}.`}
        </p>
        <Button type="button" size="lg" className="mt-6 w-full" onClick={onClose}>
          Done
        </Button>
      </div>
      {/* Waits for the popup to finish opening (it slides in, which would
          move the fireworks with it) */}
      <Confetti delay={250} />
    </Modal>
  )
}

export default PaidOffModal

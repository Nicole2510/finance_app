import { useState, type FocusEvent, type PointerEvent } from 'react'
import { formatMoney } from '../../lib/money'

type Tip = { text: string; amount: string; color: string; x: number; y: number }

// A small white tooltip card, like the charts' ones, for plain HTML/SVG marks.
// Spread `tipProps(...)` on each mark; render `tip` inside the card, which
// must be `relative` (the tooltip is placed from the card's corner).
// Mouse, touch and keyboard focus all show it.
export function useHoverTip() {
  const [tip, setTip] = useState<Tip | null>(null)

  function show(el: Element, x: number, text: string, amount: string, color: string) {
    const card = el.closest('section')?.getBoundingClientRect()
    if (!card) return
    setTip({ text, amount, color, x: x - card.left, y: el.getBoundingClientRect().top - card.top })
  }

  const tipProps = (text: string, amount: string, color: string) => ({
    tabIndex: 0,
    'aria-label': `${text}: ${formatMoney(amount)}`,
    onPointerMove: (e: PointerEvent<Element>) =>
      show(e.currentTarget, e.clientX, text, amount, color),
    onFocus: (e: FocusEvent<Element>) => {
      const r = e.currentTarget.getBoundingClientRect()
      show(e.currentTarget, r.left + r.width / 2, text, amount, color)
    },
    onPointerLeave: () => setTip(null),
    onBlur: () => setTip(null),
  })

  const node = tip && (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-[12px] border border-[#e7e4f0] bg-white px-3 py-2 text-[13px] whitespace-nowrap text-foreground shadow-[0_12px_32px_-16px_rgba(30,27,46,0.35)]"
      style={{ left: tip.x, top: tip.y - 8 }}
    >
      <span
        className="mr-1.5 inline-block size-2 rounded-full shadow-[inset_0_0_0_1px_#cfc7e3]"
        style={{ background: tip.color }}
      />
      {tip.text}
      <b className="ml-2 tabular-nums">{formatMoney(tip.amount)}</b>
    </div>
  )

  return { tipProps, tip: node }
}

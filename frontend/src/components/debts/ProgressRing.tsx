import { cn } from '@/lib/utils'

type Props = {
  percent: number // 0–100
  tone?: 'violet' | 'green' // green for money coming back to you
  size?: number // in pixels
  label?: string // read out by screen readers, e.g. "34% paid off"
}

// A circle that fills up clockwise from the top, with the percent inside
function ProgressRing({ percent, tone = 'violet', size = 96, label }: Props) {
  const r = 42
  const length = 2 * Math.PI * r

  return (
    <div
      className="relative grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `${percent}%`}
    >
      <svg viewBox="0 0 96 96" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="48" cy="48" r={r} fill="none" strokeWidth="8" className="stroke-muted" />
        {percent > 0 && (
          <circle
            cx="48"
            cy="48"
            r={r}
            fill="none"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${(length * percent) / 100} ${length}`}
            className={cn(tone === 'green' ? 'stroke-(--green)' : 'stroke-primary')}
          />
        )}
      </svg>
      <span className="text-[15px] font-semibold tabular-nums" aria-hidden>
        {percent}%
      </span>
    </div>
  )
}

export default ProgressRing

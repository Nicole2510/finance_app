import { cn } from '@/lib/utils'

type Props = {
  size?: 'large' | 'small' // large for a page, small inside a card or modal
  label?: string // what screen readers hear
  className?: string
}

// The two sizes: the ring's width and the thickness of its line, in pixels
const SIZES = { large: [44, 4], small: [24, 3] } as const

// Nayad's loading ring: a violet line that fades out towards its tail and
// spins (slowly, for people who ask their device for less motion). It stays
// invisible for the first 300ms, so a quick load doesn't flash it up.
function Spinner({ size = 'large', label = 'Loading', className }: Props) {
  const [width, line] = SIZES[size]
  return (
    <div role="status" className={cn('inline-grid animate-appear-late', className)}>
      <span
        aria-hidden
        className="relative block animate-spin rounded-full [animation-duration:0.9s] motion-reduce:[animation-duration:3s]"
        style={{
          width,
          height: width,
          // Clear at the tail, building up to solid violet at the head
          background:
            'conic-gradient(transparent 0deg, color-mix(in srgb, var(--primary) 15%, transparent) 60deg, var(--primary) 330deg, transparent 331deg)',
          // Cuts out the middle, leaving just a ring
          mask: `radial-gradient(farthest-side, transparent calc(100% - ${line}px), #000 calc(100% - ${line}px + 0.5px))`,
        }}
      >
        {/* A round dot on the head, so the line ends softly */}
        <span
          className="absolute top-0 left-1/2 rounded-full bg-primary"
          style={{
            width: line,
            height: line,
            transform: 'translateX(-50%) rotate(-30deg)',
            transformOrigin: `50% ${width / 2}px`,
          }}
        />
      </span>
      <span className="sr-only">{label}</span>
    </div>
  )
}

// A large spinner in the middle of where a page's content will appear
export function PageSpinner({ className }: { className?: string }) {
  return (
    <div className={cn('grid min-h-[50vh] place-items-center', className)}>
      <Spinner />
    </div>
  )
}

export default Spinner

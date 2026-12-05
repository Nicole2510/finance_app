import { cn } from '@/lib/utils'

// A grey shape standing in for content that's still loading, with a soft
// light sweeping across it (still, for people who ask for less motion).
// Size and shape come from className, e.g. "h-3 w-1/3" or "size-9 rounded-full".
function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      data-skeleton
      className={cn(
        'relative block overflow-hidden rounded-lg bg-[#ebe8f2]',
        'after:absolute after:inset-0 after:animate-sweep after:bg-linear-to-r after:from-transparent after:via-white/60 after:to-transparent motion-reduce:after:hidden',
        className,
      )}
    />
  )
}

export default Skeleton

import { cn } from '@/lib/utils'
import Skeleton from '../Skeleton'

// The rough shape of each card's content, drawn in grey while it loads
export type CardShape =
  | 'accounts'
  | 'plan'
  | 'ring'
  | 'income'
  | 'list'
  | 'donut'
  | 'trend' // a big figure above a chart (Spending over time)
  | 'lines' // a legend row above a chart (Category trends)

type Props = {
  title: string // the card's real title, so the page looks the same while loading
  shape: CardShape
  violet?: boolean // for cards with a violet background
  className?: string // e.g. a min height to match the real card
}

// A label bar and an amount bar on one line, with a progress bar below
function BarRows({ count, track }: { count: number; track: string }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className="flex flex-col gap-2">
      <div className="flex justify-between gap-4">
        <Skeleton className="h-3 w-2/5" />
        <Skeleton className="h-3 w-1/5" />
      </div>
      <Skeleton className={cn('w-full rounded-full', track)} />
    </div>
  ))
}

// An empty chart: faint grid lines with a soft grey band along the bottom
function EmptyChart() {
  return (
    <div className="relative h-[300px]">
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className="absolute inset-x-0 h-px bg-[#ece9f3]"
          style={{ top: `${8 + i * 28}%` }}
        />
      ))}
      <Skeleton className="absolute inset-x-0 bottom-[12%] h-1/4 rounded-xl opacity-60" />
    </div>
  )
}

function Shape({ shape }: { shape: CardShape }) {
  switch (shape) {
    case 'accounts':
      return <Skeleton className="h-[120px] w-full rounded-2xl" />
    case 'plan':
      return <BarRows count={3} track="h-2" />
    case 'list':
      return <BarRows count={5} track="h-1.5" />
    case 'ring':
      return (
        <span className="mx-auto block size-[150px] rounded-full border-[14px] border-[#ebe8f2]" />
      )
    case 'donut':
      return (
        <span className="mx-auto block size-[130px] rounded-full border-[20px] border-[#ebe8f2]" />
      )
    case 'trend':
      return (
        <>
          <Skeleton className="h-7 w-1/4" />
          <EmptyChart />
        </>
      )
    case 'lines':
      return (
        <>
          <div className="flex flex-wrap gap-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-16" />
          </div>
          <EmptyChart />
        </>
      )
    case 'income':
      return (
        <>
          <Skeleton className="h-8 w-2/5" />
          <Skeleton className="h-3 w-1/3" />
          <Skeleton className="h-2 w-full rounded-full" />
        </>
      )
  }
}

// A card's outline while its data loads: the real title, and grey shapes
// where the content will go. The shapes wait 300ms before showing, so a quick
// load goes straight to the content.
function LoadingCard({ title, shape, violet = false, className }: Props) {
  return (
    <section
      aria-busy
      aria-label={`${title}, loading`}
      className={cn(
        'flex min-h-[190px] flex-col gap-3.5 rounded-[22px] p-5',
        // On violet, the shapes are see-through white instead of grey
        violet ? 'bg-primary text-white [&_[data-skeleton]]:bg-white/20' : 'bg-card',
        className,
      )}
    >
      <h2 className="text-lg font-medium">{title}</h2>
      <div className="flex flex-1 animate-appear-late flex-col justify-center gap-3">
        <Shape shape={shape} />
      </div>
    </section>
  )
}

export default LoadingCard

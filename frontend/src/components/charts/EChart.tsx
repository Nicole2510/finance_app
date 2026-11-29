import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { echarts, type ChartOption } from '../../lib/charts/echarts'

type Props = {
  option: ChartOption // what to draw (ECharts' settings object)
  label: string // what the chart shows, for screen readers
  className?: string // give it a height, e.g. "h-64"
}

// Draws an ECharts chart in a box: updates when `option` changes, resizes
// with its container, and cleans up when it goes away
function EChart({ option, label, className }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<ReturnType<typeof echarts.init> | null>(null)

  // Create the chart once, keep it sized to its box, dispose of it at the end
  useEffect(() => {
    if (!box.current) return
    const instance = echarts.init(box.current, null, { renderer: 'svg' })
    chart.current = instance
    const resize = new ResizeObserver(() => instance.resize())
    resize.observe(box.current)
    return () => {
      resize.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [])

  // Redraw whenever the data or settings change
  useEffect(() => {
    chart.current?.setOption(option, { notMerge: true })
  }, [option])

  return <div ref={box} role="img" aria-label={label} className={cn('w-full', className)} />
}

export default EChart

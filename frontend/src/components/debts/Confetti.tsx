import { useEffect, useRef } from 'react'
import confetti from 'canvas-confetti'

type Props = {
  delay?: number // ms to wait first, e.g. while a popup animates in
}

const DURATION = 5000 // ms of fireworks

// The "Fireworks" effect from the canvas-confetti demo: bursts in every
// direction from random spots on the left and right of the screen, for 5
// seconds, getting smaller as it ends. Drawn on its own full-screen canvas,
// so inside a popup it shows above the popup and the dimmed page (the
// library's usual canvas sits under popups). Nothing for people who turned
// off motion in their settings.
function Confetti({ delay = 0 }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!canvas.current) return
    const fire = confetti.create(canvas.current, { resize: true, disableForReducedMotion: true })
    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 }
    const between = (min: number, max: number) => Math.random() * (max - min) + min

    let interval = 0
    const start = setTimeout(() => {
      const end = Date.now() + DURATION
      interval = window.setInterval(() => {
        const timeLeft = end - Date.now()
        if (timeLeft <= 0) return clearInterval(interval)
        const particleCount = 50 * (timeLeft / DURATION)
        fire({
          ...defaults,
          particleCount,
          origin: { x: between(0.1, 0.3), y: Math.random() - 0.2 },
        })
        fire({
          ...defaults,
          particleCount,
          origin: { x: between(0.7, 0.9), y: Math.random() - 0.2 },
        })
      }, 250)
    }, delay)

    return () => {
      clearTimeout(start)
      clearInterval(interval)
      fire.reset()
    }
  }, [delay])

  return (
    <canvas
      ref={canvas}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-50 h-screen w-screen"
    />
  )
}

export default Confetti

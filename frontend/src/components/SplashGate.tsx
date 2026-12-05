import { useEffect } from 'react'
import { useAuth } from '@clerk/react'

// How long the last quick fill takes, then the fade (match index.html)
const FILL_MS = 350
const FADE_MS = 350

// Finishes the splash screen in index.html: the water fills to the top
// quickly, then the splash fades away to show the page
function hideSplash() {
  const splash = document.getElementById('splash')
  const level = splash?.querySelector<SVGGElement>('.level')
  if (!splash || !level || splash.classList.contains('done')) return

  // Hold the water where the slow fill has got to, so the quick fill
  // carries on from there instead of jumping back to the start
  level.style.transform = getComputedStyle(level).transform
  splash.classList.add('done')
  // Reading the style makes the browser apply the held position first...
  void getComputedStyle(level).transform
  // ...so letting go now rises smoothly to the top (the "done" style)
  level.style.removeProperty('transform')

  setTimeout(() => splash.classList.add('gone'), FILL_MS)
  setTimeout(() => splash.remove(), FILL_MS + FADE_MS)
}

// If sign-in never finishes loading, show the page anyway after this long,
// rather than leaving the splash up forever
const GIVE_UP_AFTER_MS = 15_000

// Keeps the splash screen up until Clerk knows whether you're signed in, so a
// reload goes straight from the splash to the page with no flash in between
function SplashGate() {
  const { isLoaded } = useAuth()

  useEffect(() => {
    if (isLoaded) hideSplash()
  }, [isLoaded])

  useEffect(() => {
    const timer = setTimeout(hideSplash, GIVE_UP_AFTER_MS)
    return () => clearTimeout(timer)
  }, [])

  return null
}

export default SplashGate

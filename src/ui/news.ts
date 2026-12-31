import { useEffect, useRef } from 'react'

const EVERY = 10_000
const STOP_AFTER = 10 * 60_000

/**
 * Looks for news every ten seconds while the page is in view, and at once when
 * somebody comes back to it. Ten minutes without a touch or a key and it stops,
 * so an open tab does not keep the database awake all night.
 */
export function useNews(on: boolean, look: () => void) {
  const latest = useRef(look)
  useEffect(() => { latest.current = look })
  useEffect(() => {
    if (!on) return
    let touched = Date.now()
    const touch = () => {
      const slept = Date.now() - touched >= STOP_AFTER
      touched = Date.now()
      if (slept) latest.current()
    }
    const back = () => { if (!document.hidden) { touched = Date.now(); latest.current() } }
    const t = setInterval(() => { if (!document.hidden && Date.now() - touched < STOP_AFTER) latest.current() }, EVERY)
    addEventListener('pointerdown', touch)
    addEventListener('keydown', touch)
    document.addEventListener('visibilitychange', back)
    return () => {
      clearInterval(t)
      removeEventListener('pointerdown', touch)
      removeEventListener('keydown', touch)
      document.removeEventListener('visibilitychange', back)
    }
  }, [on])
}

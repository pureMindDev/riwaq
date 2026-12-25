import { useEffect } from 'react'

// Scrolls the page slowly by itself, like turning pages while reading. `pxPerSecond` for speeds 1 to 5.
export const AUTO_SPEEDS = [0, 18, 36, 64, 100, 150]
export function useAutoScroll(on, speed, onDone) {
  useEffect(() => {
    if (!on) return undefined
    let raf = 0
    let last = performance.now()
    let carry = 0
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      carry += AUTO_SPEEDS[speed] * dt
      const whole = Math.floor(carry)
      if (whole >= 1) { carry -= whole; window.scrollBy(0, whole) }
      const el = document.scrollingElement
      if (el && el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { onDone?.(); return }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    // touching the screen takes control back
    const stop = () => onDone?.()
    window.addEventListener('touchstart', stop, { passive: true })
    window.addEventListener('wheel', stop, { passive: true })
    return () => { cancelAnimationFrame(raf); window.removeEventListener('touchstart', stop); window.removeEventListener('wheel', stop) }
  }, [on, speed, onDone])
}

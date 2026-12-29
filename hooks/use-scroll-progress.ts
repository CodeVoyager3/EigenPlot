'use client'

import { useEffect, useRef, type RefObject } from 'react'

/** Where an element is on screen, before any animation moves it. */
export type Measure = (rect: DOMRect, viewportHeight: number) => number

/** 0 when the top edge appears at the bottom of the screen, 1 once it has risen by `share` of it. */
export const entering =
  (share: number): Measure =>
  (rect, vh) =>
    (vh - rect.top) / (vh * share)

/** 0 while the element is at the top of the screen, 1 once it has scrolled out above it. */
export const leaving: Measure = (rect) => -rect.top / rect.height

/**
 * Writes scroll progress (0 to 1) to the CSS variable `--p` on an element. The
 * stylesheet decides what moves, so reduced motion and small screens are handled
 * there, and the browser keeps scrolling natively: nothing here hijacks the wheel.
 *
 * Measure an element that is not itself transformed, or the reading feeds back.
 */
export function useScrollProgress(
  ref: RefObject<HTMLElement | null>,
  measure: Measure,
  onChange?: (progress: number) => void
) {
  const latest = useRef({ measure, onChange })
  useEffect(() => {
    latest.current = { measure, onChange }
  })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let frame = 0
    let last = -1
    const update = () => {
      frame = 0
      const raw = latest.current.measure(el.getBoundingClientRect(), window.innerHeight)
      const p = Math.min(1, Math.max(0, raw))
      if (Math.abs(p - last) < 0.0005) return
      last = p
      el.style.setProperty('--p', p.toFixed(4))
      latest.current.onChange?.(p)
    }
    const request = () => {
      frame ||= requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      el.style.removeProperty('--p')
    }
  }, [ref])
}

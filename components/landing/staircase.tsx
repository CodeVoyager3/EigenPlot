'use client'

import { useRef, type ReactNode } from 'react'
import { entering, useScrollProgress } from '@/hooks/use-scroll-progress'

const rise = entering(0.62)

/** Its `.rc-stairs` children start as descending steps and level out as they scroll into view. */
export function Staircase({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useScrollProgress(ref, rise)
  return <div ref={ref}>{children}</div>
}

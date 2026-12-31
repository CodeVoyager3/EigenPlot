'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { GraphThumbnail } from '@/components/graph/graph-thumbnail'
import { SteppedHeart, SteppedSide } from '@/components/landing/stepped-art'
import { entering, useScrollProgress } from '@/hooks/use-scroll-progress'
import { colorForIndex } from '@/lib/graph-colors'
import { encodeGraphState } from '@/lib/graph-share'
import { cn } from '@/lib/utils'

interface Example {
  id: string
  label: string
  words: string
  equations: string[]
  /** Half the width of the visible square, in graph units. */
  span: number
  slider: { min: number; max: number; step: number; start: number; label: string }
}

const EXAMPLES: Example[] = [
  {
    id: 'functions',
    label: 'Functions',
    words: 'sine wave with frequency 2',
    equations: ['y = sin(a*x)'],
    span: 3.5,
    slider: { min: 0.5, max: 6, step: 0.1, start: 2, label: 'Frequency' },
  },
  {
    id: 'relations',
    label: 'Relations',
    words: 'heart shape',
    equations: ['(x^2 + y^2 - a)^3 = a*x^2*y^3'],
    span: 4.5,
    slider: { min: 1, max: 9, step: 0.1, start: 4, label: 'Size' },
  },
  {
    id: 'polar',
    label: 'Polar curves',
    words: 'rose curve with 7 petals',
    equations: ['r = 4*cos(a*theta)'],
    span: 5,
    slider: { min: 1, max: 9, step: 1, start: 7, label: 'Petal factor' },
  },
  {
    id: 'fields',
    label: 'Vector fields',
    words: 'damped pendulum phase portrait',
    equations: ['vec(y, -sin(x) - a*y)'],
    span: 6,
    slider: { min: 0, max: 1, step: 0.05, start: 0.25, label: 'Damping' },
  },
]

/** Must match the `pinned` variant in globals.css. */
const PINNED = '(min-height: 620px) and (prefers-reduced-motion: no-preference)'
/** Scrolling between two examples, as a share of the screen height. Also used in the CSS. */
const STEP = 0.55
/** Share of a step spent sweeping the slider; the rest leaves time to read. */
const SWEEP = 0.65

// Full size just before the stage pins
const grow = entering(0.7)

/**
 * The section is taller than the screen and its content sticks, so ordinary
 * scrolling walks through the examples and redraws each graph on the way.
 * Short screens and reduced motion get the same content with plain buttons.
 *
 * Drawn by the same engine as the calculator, so what is shown is what people get.
 */
export function LiveExamples() {
  const sectionRef = useRef<HTMLElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  /** How far scrolling has moved each slider that nobody has touched. */
  const [sweep, setSweep] = useState(1)
  const [values, setValues] = useState<Record<string, number>>({})
  const [link, setLink] = useState('/calculator')

  useScrollProgress(frameRef, grow)
  useScrollProgress(
    sectionRef,
    (rect, vh) => -rect.top / Math.max(1, rect.height - vh),
    (p) => {
      if (!window.matchMedia(PINNED).matches) return
      const at = Math.min(p * EXAMPLES.length, EXAMPLES.length - 0.001)
      setIndex(Math.floor(at))
      setSweep(Math.min(1, (at % 1) / SWEEP))
    }
  )

  const example = EXAMPLES[index]
  const { id, slider } = example
  const swept = slider.min + (slider.start - slider.min) * sweep
  const value = values[id] ?? Number((Math.round(swept / slider.step) * slider.step).toFixed(2))

  // On phones the row of buttons scrolls sideways: keep the current one in view
  useEffect(() => {
    const tabs = tabsRef.current
    const tab = tabs?.children[index] as HTMLElement | undefined
    if (!tabs || !tab) return
    tabs.scrollTo({ left: tab.offsetLeft - (tabs.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' })
  }, [index])

  const show = (next: number) => {
    const section = sectionRef.current
    if (!section || !window.matchMedia(PINNED).matches) {
      setIndex(next)
      setSweep(1)
      return
    }
    // Land where the example has finished drawing
    const top = section.getBoundingClientRect().top + window.scrollY
    window.scrollTo({
      top: top + (next + SWEEP + 0.1) * STEP * window.innerHeight,
      behavior: 'smooth',
    })
  }

  const params = useMemo(() => ({ a: value }), [value])
  const equations = useMemo(
    () => example.equations.map((expression, i) => ({ expression, color: colorForIndex(i) })),
    [example]
  )
  const viewport = useMemo(
    () => ({ xMin: -example.span, xMax: example.span, yMin: -example.span, yMax: example.span }),
    [example]
  )

  useEffect(() => {
    let active = true
    const list = equations.map((e, i) => ({ ...e, id: String(i), visible: true, createdAt: i }))
    void encodeGraphState(list, viewport, params).then((token) => {
      if (active) setLink(`/calculator?s=${encodeURIComponent(token)}`)
    })
    return () => {
      active = false
    }
  }, [equations, viewport, params])

  return (
    <section
      id="examples"
      ref={sectionRef}
      aria-labelledby="examples-heading"
      className="rc-examples"
      style={{ '--steps': EXAMPLES.length, '--step': STEP } as CSSProperties}
    >
      <div className="rc-examples-stage">
        <div className="rc-container flex w-full flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div>
            <h2 id="examples-heading" className="rc-heading">
              Say it, then <span className="rc-heading-accent">play with it</span>
            </h2>
            <p className="rc-sub mt-3 max-w-xl pinned:max-md:hidden">
              These are live graphs. Move the slider, then open one in the calculator to keep going.
            </p>
          </div>
          <div
            ref={tabsRef}
            className="relative flex gap-2 max-md:-mx-5 max-md:overflow-x-auto max-md:px-5 max-md:py-1 md:flex-wrap"
            role="group"
            aria-label="Kinds of graph"
          >
            {EXAMPLES.map((e, i) => (
              <button
                key={e.id}
                type="button"
                aria-pressed={i === index}
                onClick={() => show(i)}
                className={cn(
                  'h-11 shrink-0 cursor-pointer rounded-full border px-4 text-[15px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b588c]',
                  i === index
                    ? 'border-[#0a0a0a] bg-[#0a0a0a] text-white'
                    : 'border-[#c3cad8] bg-white text-[#374151] hover:border-[#3b588c]'
                )}
              >
                {e.label}
              </button>
            ))}
          </div>
        </div>

        <div ref={frameRef} className="mt-6 min-h-0 w-full flex-1">
          <div className="rc-frame mx-auto grid h-full max-w-[1360px] overflow-hidden rounded-[20px] border border-[#d5dbe6] bg-white max-md:grid-rows-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2fr)_minmax(0,4fr)]">
            <div className="rc-sky relative isolate flex flex-col gap-3 overflow-hidden p-5 max-md:order-last md:gap-6 md:p-8 md:pr-20">
              <SteppedHeart className="absolute bottom-28 left-8 -z-10 hidden w-44 text-white/25 lg:pinned:[@media(min-height:800px)]:block" />
              <SteppedSide className="absolute top-0 -right-px -z-10 h-[1152px] w-[72px] text-white max-md:hidden" />
              <div>
                <h3 className="text-sm text-[#2f3b50] pinned:max-md:sr-only">You describe</h3>
                <p className="mt-1 text-lg leading-snug font-medium text-balance md:text-xl">
                  “{example.words}”
                </p>
              </div>
              <div>
                <h3 className="text-sm text-[#2f3b50] pinned:max-md:sr-only">EigenPlot draws</h3>
                <ul className="mt-1.5 space-y-1.5">
                  {equations.map((e) => (
                    <li key={e.expression} className="flex items-center gap-2.5 font-mono text-[15px]">
                      <span
                        className="size-3 shrink-0 rounded-full"
                        style={{ backgroundColor: e.color }}
                        aria-hidden="true"
                      />
                      <span className="break-all">{e.expression}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <label className="block">
                <span className="flex justify-between text-[15px] font-medium">
                  {slider.label}
                  <span className="tabular-nums">a = {value}</span>
                </span>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={value}
                  onChange={(e) => setValues((v) => ({ ...v, [id]: Number(e.target.value) }))}
                  className="h-10 w-full cursor-pointer accent-[#1f3a68] md:h-11"
                />
              </label>
              <Link href={link} className="rc-action rc-action-dark mt-auto self-start">
                Open in calculator
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <GraphThumbnail
              equations={equations}
              viewport={viewport}
              params={params}
              labels
              className="min-h-[300px] w-full md:min-h-[440px] pinned:h-full pinned:min-h-0"
            />
          </div>
        </div>
      </div>
    </section>
  )
}

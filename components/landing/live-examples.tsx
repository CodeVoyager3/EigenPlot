'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { GraphThumbnail } from '@/components/graph/graph-thumbnail'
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
    words: 'sine wave with amplitude 3 and frequency 2',
    equations: ['y = 3*sin(a*x)'],
    span: 7,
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

/** Drawn by the same engine as the calculator, so what is shown is what people get. */
export function LiveExamples() {
  const [id, setId] = useState(EXAMPLES[0].id)
  const [values, setValues] = useState<Record<string, number>>({})
  const [link, setLink] = useState('/calculator')

  const example = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0]
  const { slider } = example
  const value = values[id] ?? slider.start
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
    <section id="examples" aria-labelledby="examples-heading" className="rc-section">
      <div className="rc-container">
        <h2 id="examples-heading" className="rc-heading">
          Say it, then <span className="rc-heading-accent">play with it</span>
        </h2>
        <p className="rc-sub mt-4 max-w-xl">
          These are live graphs. Move the slider, then open one in the calculator to keep going.
        </p>

        <div className="mt-8 flex flex-wrap gap-2" role="group" aria-label="Kinds of graph">
          {EXAMPLES.map((e) => (
            <button
              key={e.id}
              type="button"
              aria-pressed={e.id === id}
              onClick={() => setId(e.id)}
              className={cn(
                'h-11 cursor-pointer rounded-full border px-4 text-[15px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3b588c]',
                e.id === id
                  ? 'border-[#0a0a0a] bg-[#0a0a0a] text-white'
                  : 'border-[#c3cad8] bg-white text-[#374151] hover:border-[#3b588c]'
              )}
            >
              {e.label}
            </button>
          ))}
        </div>

        <div className="mt-5 grid overflow-hidden rounded-2xl border border-[#d5dbe6] md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="flex flex-col gap-6 border-[#d5dbe6] bg-[#f7f9fc] p-6 max-md:order-last max-md:border-t sm:p-8 md:border-r">
            <div>
              <h3 className="text-sm text-[#4b5563]">You describe</h3>
              <p className="mt-1 text-xl leading-snug font-medium text-balance">“{example.words}”</p>
            </div>
            <div>
              <h3 className="text-sm text-[#4b5563]">EigenPlot draws</h3>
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
                className="mt-1 h-11 w-full cursor-pointer accent-[#3b588c]"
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
            className="aspect-square w-full sm:aspect-[4/3] md:aspect-auto md:h-full md:min-h-[460px]"
          />
        </div>
      </div>
    </section>
  )
}

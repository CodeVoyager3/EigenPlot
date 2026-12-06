'use client'

import React, { useMemo, useState } from 'react'
import { Eye, EyeOff, SlidersHorizontal, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

interface CurveConfig {
  id: string
  label: string
  color: string
  fn: (x: number, freq: number) => number
}

const CURVES: CurveConfig[] = [
  {
    id: 'damped',
    label: 'y = e^(-0.15x) · sin(a·x)',
    color: '#3b82f6',
    fn: (x, a) => Math.exp(-0.15 * Math.abs(x)) * Math.sin(a * x) * 2.2,
  },
  {
    id: 'wave',
    label: 'y = 0.8 · cos(x)',
    color: '#10b981',
    fn: (x) => 0.8 * Math.cos(x),
  },
  {
    id: 'parabola',
    label: 'y = 0.12x² - 1.4',
    color: '#f59e0b',
    fn: (x) => 0.12 * x * x - 1.4,
  },
]

const WIDTH = 720
const HEIGHT = 360
const X_MIN = -6
const X_MAX = 6
const Y_MIN = -3
const Y_MAX = 3

function toSvgX(x: number) {
  return ((x - X_MIN) / (X_MAX - X_MIN)) * WIDTH
}

function toSvgY(y: number) {
  return HEIGHT - ((y - Y_MIN) / (Y_MAX - Y_MIN)) * HEIGHT
}

function buildPath(fn: (x: number, a: number) => number, a: number): string {
  const steps = 220
  let d = ''
  for (let i = 0; i <= steps; i++) {
    const x = X_MIN + (i / steps) * (X_MAX - X_MIN)
    const y = fn(x, a)
    const sx = toSvgX(x).toFixed(1)
    const sy = toSvgY(y).toFixed(1)
    d += i === 0 ? `M ${sx} ${sy}` : ` L ${sx} ${sy}`
  }
  return d
}

export function HeroGraphPreview() {
  const [visible, setVisible] = useState<Record<string, boolean>>({
    damped: true,
    wave: true,
    parabola: true,
  })
  const [freq, setFreq] = useState(2.5)

  const paths = useMemo(
    () =>
      CURVES.map((c) => ({
        ...c,
        d: buildPath(c.fn, freq),
      })),
    [freq]
  )

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-background shadow-sm">
      {/* Top window bar */}
      <div className="flex items-center justify-between border-b border-border/70 bg-muted/40 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-zinc-400/50" />
          <span className="size-2.5 rounded-full bg-zinc-400/50" />
          <span className="size-2.5 rounded-full bg-zinc-400/50" />
          <span className="ml-2 font-mono text-xs text-muted-foreground">
            eigenplot — harmonic-analysis.ep
          </span>
        </div>
        <div className="hidden items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-flex">
          <Sparkles className="size-3 text-primary" aria-hidden="true" />
          <span>Interactive Preview</span>
        </div>
      </div>

      {/* Main split workspace */}
      <div className="grid lg:grid-cols-12">
        {/* Equation List Sidebar */}
        <div className="flex flex-col justify-between border-b border-border/70 bg-card/60 p-4 lg:col-span-4 lg:border-r lg:border-b-0">
          <div className="space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Expressions
            </p>
            {CURVES.map((curve) => {
              const isOn = visible[curve.id]
              return (
                <button
                  key={curve.id}
                  type="button"
                  onClick={() =>
                    setVisible((prev) => ({ ...prev, [curve.id]: !prev[curve.id] }))
                  }
                  aria-pressed={isOn}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isOn
                      ? 'border-border bg-background text-foreground shadow-2xs'
                      : 'border-transparent bg-muted/40 text-muted-foreground opacity-60'
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: curve.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate">{curve.label}</span>
                  </span>
                  {isOn ? (
                    <Eye className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <EyeOff className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </div>

          {/* Parameter Slider */}
          <div className="mt-5 rounded-lg border border-border/70 bg-muted/30 p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Parameter a</span>
              </span>
              <span className="font-mono tabular-nums text-foreground">
                {freq.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              aria-label="Frequency parameter a"
              min={0.5}
              max={6.0}
              step={0.1}
              value={freq}
              onChange={(e) => setFreq(parseFloat(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-primary"
            />
          </div>
        </div>

        {/* Coordinate Plane SVG */}
        <div className="relative bg-background p-3 sm:p-4 lg:col-span-8">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-full w-full select-none"
            role="img"
            aria-label="Interactive mathematical function plot"
          >
            {/* Vertical grid lines */}
            {[-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map((x) => (
              <line
                key={`vx-${x}`}
                x1={toSvgX(x)}
                y1={0}
                x2={toSvgX(x)}
                y2={HEIGHT}
                className="stroke-border/50"
                strokeWidth={1}
              />
            ))}

            {/* Horizontal grid lines */}
            {[-2, -1, 1, 2].map((y) => (
              <line
                key={`hy-${y}`}
                x1={0}
                y1={toSvgY(y)}
                x2={WIDTH}
                y2={toSvgY(y)}
                className="stroke-border/50"
                strokeWidth={1}
              />
            ))}

            {/* X & Y Axes */}
            <line
              x1={0}
              y1={toSvgY(0)}
              x2={WIDTH}
              y2={toSvgY(0)}
              className="stroke-muted-foreground/50"
              strokeWidth={1.5}
            />
            <line
              x1={toSvgX(0)}
              y1={0}
              x2={toSvgX(0)}
              y2={HEIGHT}
              className="stroke-muted-foreground/50"
              strokeWidth={1.5}
            />

            {/* Plotted Curves */}
            {paths.map(
              (curve) =>
                visible[curve.id] && (
                  <path
                    key={curve.id}
                    d={curve.d}
                    fill="none"
                    stroke={curve.color}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )
            )}
          </svg>
        </div>
      </div>
    </div>
  )
}

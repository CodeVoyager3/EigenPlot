'use client'

import React, { useMemo, useState } from 'react'
import { Eye, EyeOff, SlidersHorizontal } from 'lucide-react'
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
    color: '#3b588c',
    fn: (x, a) => Math.exp(-0.15 * Math.abs(x)) * Math.sin(a * x) * 2.2,
  },
  {
    id: 'wave',
    label: 'y = 0.8 · cos(x)',
    color: '#dd6f86',
    fn: (x) => 0.8 * Math.cos(x),
  },
  {
    id: 'parabola',
    label: 'y = 0.12x² - 1.4',
    color: '#6b9be0',
    fn: (x) => 0.12 * x * x - 1.4,
  },
]

const WIDTH = 820
const HEIGHT = 460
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
    <div className="overflow-hidden rounded-lg border border-[#e5e8ef] bg-white">
      {/* Top bar */}
      <div className="flex items-center justify-between border-b border-[#e5e8ef] bg-[#f7f9fc] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-[#3b588c]" />
          <span className="size-2 rounded-full bg-[#7fa7e6]" />
          <span className="size-2 rounded-full bg-[#dd6f86]" />
          <span className="ml-2 font-mono text-[11px] text-[#6b7280]">
            eigenplot — harmonic-analysis.ep
          </span>
        </div>
        <span className="hidden font-mono text-[11px] text-[#3b588c] sm:inline">
          LIVE PREVIEW
        </span>
      </div>

      {/* Main split workspace */}
      <div className="grid md:grid-cols-12">
        {/* Equation List Sidebar */}
        <div className="flex flex-col justify-between border-b border-[#e5e8ef] bg-[#fafbfd] p-6 md:col-span-4 md:border-r md:border-b-0">
          <div className="space-y-2.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#8a94a6]">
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
                    'flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-left font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]',
                    isOn
                      ? 'border-[#dce3f0] bg-white text-[#0a0a0a]'
                      : 'border-transparent bg-transparent text-[#8a94a6] opacity-65'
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
                    <Eye className="size-4 shrink-0 text-[#4b5563]" aria-hidden="true" />
                  ) : (
                    <EyeOff className="size-4 shrink-0 text-[#9ca3af]" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </div>

          {/* Parameter Slider */}
          <div className="mt-6 rounded-md border border-[#e5e8ef] bg-white p-4">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#0a0a0a]">
                <SlidersHorizontal className="size-3.5 text-[#3b588c]" aria-hidden="true" />
                <span>Parameter a</span>
              </span>
              <span className="font-mono tabular-nums text-[#3b588c]">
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
              className="h-1.5 w-full cursor-pointer accent-[#3b588c]"
            />
          </div>
        </div>

        {/* Coordinate Plane SVG */}
        <div className="relative bg-white p-5 sm:p-6 md:col-span-8">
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
                stroke="#eef1f6"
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
                stroke="#eef1f6"
                strokeWidth={1}
              />
            ))}

            {/* X & Y Axes */}
            <line
              x1={0}
              y1={toSvgY(0)}
              x2={WIDTH}
              y2={toSvgY(0)}
              stroke="#cbd5e1"
              strokeWidth={1.5}
            />
            <line
              x1={toSvgX(0)}
              y1={0}
              x2={toSvgX(0)}
              y2={HEIGHT}
              stroke="#cbd5e1"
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
                    strokeWidth={2.4}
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

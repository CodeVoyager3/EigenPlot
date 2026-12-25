'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import {
  BrainCircuit,
  ScanLine,
  Sparkles,
  LineChart,
  Zap,
  ArrowRight,
} from 'lucide-react'

const capabilities = [
  {
    id: 0,
    index: '01',
    shortLabel: 'Semantic Input',
    title: 'Semantic Math Input',
    equation: 'y = e^(-0.2x) · sin(4x)',
    description:
      'Describe complex functions in plain English. Our AI transforms "a decaying sine wave" into precise mathematical expressions and renders them instantly on the coordinate plane.',
    image:
      'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?q=80&w=1000&auto=format&fit=crop',
    icon: BrainCircuit,
    badge: 'Natural Language',
  },
  {
    id: 1,
    index: '02',
    shortLabel: 'Vision OCR',
    title: 'Vision OCR Digitization',
    equation: '∂²u / ∂t² = c² ∇²u',
    description:
      'Snap a photo of handwritten whiteboard notes. EigenPlot recognizes multivariate calculus and implicit relations, digitizing them into interactive models.',
    image:
      'https://images.unsplash.com/photo-1509228468518-180dd4864904?q=80&w=1000&auto=format&fit=crop',
    icon: ScanLine,
    badge: 'Handwriting Sync',
  },
  {
    id: 2,
    index: '03',
    shortLabel: 'Pattern Analysis',
    title: 'Predictive Pattern Analysis',
    equation: 'f(x) = (x² - 1) / (x - 1)',
    description:
      'The intelligence layer identifies asymptotes, roots, and points of interest before you even search for them, providing proactive insights into your data behavior.',
    image:
      'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?q=80&w=1000&auto=format&fit=crop',
    icon: Sparkles,
    badge: 'Proactive Calculus',
  },
  {
    id: 3,
    index: '04',
    shortLabel: '60fps Engine',
    title: 'High-Performance Engine',
    equation: 'vec(y, -sin(x) - 0.25*y)',
    description:
      'Built for speed, EigenPlot renders dense vector fields, implicit curves, and millions of data points at 60fps, ensuring complex simulations stay fluid.',
    image:
      'https://images.unsplash.com/photo-1639322537228-f710d846310a?q=80&w=1000&auto=format&fit=crop',
    icon: Zap,
    badge: 'C++20 + WASM',
  },
  {
    id: 4,
    index: '05',
    shortLabel: 'Regression',
    title: 'Automated Regression',
    equation: 'R² = 0.9942  (n = 1,240)',
    description:
      'Import CSV datasets and let AI suggest the best-fit curves. From linear to non-linear regression, uncover the mathematical truth in your data automatically.',
    image:
      'https://images.unsplash.com/photo-1460925895917-afdab827c52f?q=80&w=1000&auto=format&fit=crop',
    icon: LineChart,
    badge: 'Dataset Fitting',
  },
]

export default function ContentSection() {
  const [activeId, setActiveId] = useState(0)
  const current = capabilities[activeId] ?? capabilities[0]
  const Icon = current.icon

  return (
    <section
      id="ai"
      aria-labelledby="ai-capabilities-heading"
      className="rc-section"
    >
      <div className="rc-container">
        <div className="rc-meta-bar">
          <span>EigenPlot / Intelligence</span>
          <span className="hidden sm:inline">Symbolic &amp; Neural Pipeline</span>
          <span>03</span>
        </div>

        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="ai-capabilities-heading" className="rc-heading">
              Stacked for{' '}
              <span className="rc-heading-accent">Performance</span>
            </h2>
            <p className="rc-sub mt-3 max-w-xl">
              Explore the intelligence layer that turns natural language and raw
              mathematics into interactive visual reality.
            </p>
          </div>

          <div className="rc-tab-strip" role="tablist" aria-label="AI Capabilities">
            {capabilities.map((cap) => {
              const isActive = cap.id === activeId
              return (
                <button
                  key={cap.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-active={isActive}
                  onClick={() => setActiveId(cap.id)}
                  className="rc-tab-btn"
                >
                  {cap.shortLabel}
                </button>
              )
            })}
          </div>
        </div>

        <div
          className="mt-10 grid overflow-hidden rounded-lg border border-[#e5e8ef] bg-white lg:grid-cols-12"
          role="tabpanel"
        >
          <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-6 lg:border-r lg:border-[#e5e8ef]">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="inline-flex size-9 items-center justify-center rounded-md border border-[#dce3f0] bg-[#eef4fc] text-[#3b588c]">
                    <Icon className="size-4.5" aria-hidden="true" />
                  </span>
                  <span className="text-xs font-medium tracking-wide text-[#3b588c] uppercase">
                    {current.badge}
                  </span>
                </div>
                <span className="font-mono text-xs text-[#8a94a6]">
                  {current.index} / 05
                </span>
              </div>

              <h3 className="text-2xl font-normal tracking-tight text-[#0a0a0a] sm:text-3xl">
                {current.title}
              </h3>

              <p className="text-pretty text-sm leading-relaxed text-[#4b5563] sm:text-base">
                {current.description}
              </p>

              <div className="rounded-md border border-[#dce3f0] bg-[#f7f9fc] px-4 py-3 font-mono text-xs text-[#0a0a0a] sm:text-sm">
                <span className="mr-2 select-none text-[#dd6f86]">f(x) →</span>
                <span>{current.equation}</span>
              </div>
            </div>

            <div className="mt-8 pt-2">
              <Link href="/calculator" className="rc-action rc-action-dark">
                <span>Try in Calculator</span>
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="relative bg-[#f7f9fc] p-6 sm:p-8 lg:col-span-6">
            <div className="relative aspect-16/10 w-full overflow-hidden rounded-md border border-[#e5e8ef] bg-[#0a0a0a]">
              <Image
                src={current.image}
                alt={current.title}
                fill
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5 bg-gradient-to-r from-[#3b588c] via-[#7fa7e6] to-[#f7b09c]"
              />
            </div>
          </div>
        </div>

        <div className="rc-foot-rule">
          <span>AI Capabilities</span>
        </div>
      </div>
    </section>
  )
}

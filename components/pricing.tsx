import Link from 'next/link'
import { Check } from 'lucide-react'

const studentFeatures = [
  'Standard 2D/3D Graphing',
  '100 AI Semantic Prompts/mo',
  'Implicit Function Plotting',
  'Public Link Sharing',
  'Save up to 10 Projects',
]

const proFeatures = [
  'Unlimited AI Semantic Input',
  'Advanced Vision OCR Digitization',
  'Vector Field & ODE Analysis',
  'High-Precision WASM Engine',
  'Unlimited Project Storage',
  'Export to High-Res PNG/LaTeX',
  'Priority Computational Queue',
]

const labFeatures = [
  'Everything in Pro Researcher',
  'Shared Workspace & Folders',
  'Collaborative Graph Annotations',
  'Custom API Integration',
  'SSO & Admin Controls',
  'Dedicated Support Engineer',
]

export default function Pricing() {
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="rc-section"
    >
      <div className="rc-container">
        <div className="rc-meta-bar">
          <span>EigenPlot / Plans</span>
          <span className="hidden sm:inline">Transparent Pricing</span>
          <span>04</span>
        </div>

        <div className="grid gap-8 md:grid-cols-12 md:items-end">
          <div className="md:col-span-6">
            <h2 id="pricing-heading" className="rc-heading">
              Power your research with{' '}
              <span className="rc-heading-accent">EigenPlot</span>
            </h2>
          </div>
          <div className="md:col-span-6 md:border-l md:border-[#e5e8ef] md:pl-8">
            <p className="rc-sub">
              Clear, predictable plans built to scale from individual coursework
              to university labs and engineering teams.
            </p>
          </div>
        </div>

        <div className="mt-12 grid items-stretch gap-6 md:grid-cols-3">
          {/* Student Plan — Crisp White */}
          <div className="flex flex-col overflow-hidden rounded-lg border border-[#e5e8ef] bg-white">
            <div className="h-2 w-full bg-[#dce8fa]" aria-hidden="true" />
            <div className="flex flex-1 flex-col p-7">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-medium text-[#0a0a0a]">
                    Student
                  </h3>
                  <span className="font-mono text-[11px] text-[#8a94a6]">
                    TIER 01
                  </span>
                </div>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-normal tracking-tight text-[#0a0a0a]">
                    $0
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-[#6b7280]">
                  Free forever for personal use
                </p>
              </div>

              <div className="my-6 h-px w-full bg-[#e5e8ef]" />

              <ul className="flex-1 space-y-3 text-sm text-[#4b5563]">
                {studentFeatures.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-[#3b588c]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <Link
                  href="/signup"
                  className="rc-action rc-action-light w-full"
                >
                  Get Started
                </Link>
              </div>
            </div>
          </div>

          {/* Pro Researcher Plan — Hero Sky-Blue Gradient Accent */}
          <div className="flex flex-col overflow-hidden rounded-lg border border-[#3b588c]/30 bg-[#f7faff]">
            <div
              className="px-7 py-5 text-white"
              style={{
                background:
                  'linear-gradient(135deg, #3b588c 0%, #587bb8 60%, #86ace4 100%)',
              }}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-medium">Pro Researcher</h3>
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-xs">
                  Recommended
                </span>
              </div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-normal tracking-tight">$12</span>
                <span className="text-sm text-white/75">/ mo</span>
              </div>
              <p className="mt-1 text-sm text-white/80">
                Unlock the full intelligence layer
              </p>
            </div>

            <div className="flex flex-1 flex-col p-7">
              <ul className="flex-1 space-y-3 text-sm text-[#1f2937]">
                {proFeatures.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-[#3b588c]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <Link
                  href="/signup?plan=pro"
                  className="rc-action rc-action-dark w-full"
                >
                  Go Pro
                </Link>
              </div>
            </div>
          </div>

          {/* Lab & Team Plan — Editorial Black Column */}
          <div className="flex flex-col overflow-hidden rounded-lg border border-[#0a0a0a] bg-[#0a0a0a] text-white">
            <div
              className="h-2 w-full"
              style={{
                background:
                  'linear-gradient(90deg, #3b588c 0%, #7fa7e6 60%, #f7b09c 100%)',
              }}
              aria-hidden="true"
            />
            <div className="flex flex-1 flex-col p-7">
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-medium text-white">
                    Lab &amp; Team
                  </h3>
                  <span className="font-mono text-[11px] text-white/50">
                    TIER 03
                  </span>
                </div>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-normal tracking-tight text-white">
                    $39
                  </span>
                  <span className="text-sm text-white/60">/ mo</span>
                </div>
                <p className="mt-1.5 text-sm text-white/65">
                  Up to 5 seats included
                </p>
              </div>

              <div className="my-6 h-px w-full bg-white/15" />

              <ul className="flex-1 space-y-3 text-sm text-white/80">
                {labFeatures.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check
                      className="mt-0.5 size-4 shrink-0 text-[#f7b09c]"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <Link
                  href="/signup?plan=team"
                  className="rc-action rc-action-white w-full"
                >
                  Contact Sales
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="rc-foot-rule">
          <span>Pricing</span>
        </div>
      </div>
    </section>
  )
}

import {
  BrainCircuit,
  LineChart,
  Binary,
  SquareFunction,
  Share2,
  MousePointer2,
} from 'lucide-react'

const featureItems = [
  {
    index: '01',
    title: 'AI Semantic Input',
    description:
      'Describe complex functions in plain English. Type "show a decaying sine wave" and let our engine handle the symbolic translation.',
    icon: BrainCircuit,
    accent: '#3b588c',
  },
  {
    index: '02',
    title: 'Implicit Plotting',
    description:
      'Handle complex relations like x² + y² = r² with ease. Our interval-arithmetic quadtree renders implicit curves with sub-pixel smoothness.',
    icon: Binary,
    accent: '#4f73b3',
  },
  {
    index: '03',
    title: 'Real-time Analysis',
    description:
      'Instant intersection finding, root detection, and extrema inspection. Move sliders and watch the calculus update at 60fps.',
    icon: LineChart,
    accent: '#dd6f86',
  },
  {
    index: '04',
    title: 'Universal Sharing',
    description:
      'Pack your entire graph state into a single compressed URL. No database required for light sharing—just copy and send.',
    icon: Share2,
    accent: '#3b588c',
  },
  {
    index: '05',
    title: 'Vector Fields',
    description:
      'Visualize direction fields and differential equations with RK45 streamlines. Built for physics students and engineering researchers.',
    icon: SquareFunction,
    accent: '#4f73b3',
  },
  {
    index: '06',
    title: 'Precision Controls',
    description:
      'Fine-tune viewport bounds, polar coordinates, and parameter sliders with immediate visual feedback and keyboard shortcuts.',
    icon: MousePointer2,
    accent: '#dd6f86',
  },
]

export default function Features() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="rc-section"
    >
      <div className="rc-container">
        <div className="rc-meta-bar">
          <span>EigenPlot / Core Engine</span>
          <span className="hidden sm:inline">C++20 WebAssembly Architecture</span>
          <span>02</span>
        </div>

        <div className="grid gap-8 md:grid-cols-12 md:items-end">
          <div className="md:col-span-6">
            <h2 id="features-heading" className="rc-heading">
              Built for modern{' '}
              <span className="rc-heading-accent">Mathematics</span>
            </h2>
          </div>
          <div className="md:col-span-6 md:border-l md:border-[#e5e8ef] md:pl-8">
            <p className="rc-sub">
              EigenPlot combines a deterministic WebAssembly math core with an
              intuitive AI layer so every equation stays sharp, responsive, and
              legible from classroom sketches to research simulations.
            </p>
          </div>
        </div>

        <div className="mt-12 grid border-l border-t border-[#e5e8ef] sm:grid-cols-2 lg:grid-cols-3">
          {featureItems.map((item) => {
            const Icon = item.icon
            return (
              <article
                key={item.title}
                className="rc-grid-cell flex flex-col justify-between border-r border-b border-[#e5e8ef] p-7 sm:p-8"
              >
                <div>
                  <div className="mb-6 flex items-center justify-between">
                    <span className="inline-flex size-9 items-center justify-center rounded-md border border-[#e5e8ef] bg-[#f7f9fc] text-[#0a0a0a]">
                      <Icon className="size-4.5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[11px] text-[#8a94a6]">
                      {item.index}
                    </span>
                  </div>
                  <h3 className="text-lg font-medium tracking-tight text-[#0a0a0a]">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4b5563]">
                    {item.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center gap-2 pt-2">
                  <span
                    className="h-1 w-6 rounded-full"
                    style={{ backgroundColor: item.accent }}
                    aria-hidden="true"
                  />
                </div>
              </article>
            )
          })}
        </div>

        <div className="rc-foot-rule">
          <span>Core Engine</span>
        </div>
      </div>
    </section>
  )
}

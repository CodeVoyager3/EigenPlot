'use client'

import React from 'react'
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
import { DirectionAwareTabs } from '@/components/ui/direction-aware-tabs'
import { NeumorphEyebrow } from '@/components/ui/neumorph-eyebrow'
import { TextureButton } from '@/components/ui/texture-button'
import {
  TextureCardStyled,
  TextureCardContent,
} from '@/components/ui/texture-card'
import { Badge } from '@/components/ui/badge'

const capabilities = [
  {
    id: 0,
    shortLabel: 'Semantic Input',
    title: 'Semantic Math Input',
    equation: 'y = e^{-0.2x} · sin(4x)',
    description:
      'Describe complex functions in plain English. Our AI transforms "a decaying sine wave" into precise mathematical expressions and renders them instantly on the coordinate plane.',
    image:
      'https://images.unsplash.com/photo-1635070041078-e363dbe005cb?q=80&w=1000&auto=format&fit=crop',
    icon: BrainCircuit,
    badge: 'Natural Language',
  },
  {
    id: 1,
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
    shortLabel: '60fps Engine',
    title: 'High-Performance Engine',
    equation: 'F(x, y) = ⟨-y, x⟩',
    description:
      'Built for speed, EigenPlot renders dense vector fields, implicit curves, and millions of data points at 60fps, ensuring complex simulations stay fluid.',
    image:
      'https://images.unsplash.com/photo-1639322537228-f710d846310a?q=80&w=1000&auto=format&fit=crop',
    icon: Zap,
    badge: 'Sub-millisecond Frame',
  },
  {
    id: 4,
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
  const tabs = capabilities.map((cap) => {
    const Icon = cap.icon
    return {
      id: cap.id,
      label: cap.shortLabel,
      content: (
        <TextureCardStyled className="mt-6 bg-card/95">
          <TextureCardContent className="p-6 sm:p-8">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-6">
                <div className="flex items-center gap-3">
                  <div className="inline-flex size-10 items-center justify-center rounded-xl border border-border bg-muted text-foreground">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <Badge variant="secondary" className="rounded-full font-medium">
                    {cap.badge}
                  </Badge>
                </div>

                <h3 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {cap.title}
                </h3>

                <p className="text-pretty text-base leading-relaxed text-muted-foreground">
                  {cap.description}
                </p>

                <div className="rounded-xl border border-border/80 bg-muted/60 px-4 py-3 font-mono text-xs text-foreground sm:text-sm">
                  <span className="mr-2 select-none text-muted-foreground">f(x) →</span>
                  <span>{cap.equation}</span>
                </div>

                <div className="w-fit pt-1">
                  <TextureButton asChild variant="primary">
                    <Link
                      href="/calculator"
                      className="inline-flex items-center justify-center gap-2 whitespace-nowrap px-1"
                    >
                      <span>Try in Calculator</span>
                      <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                    </Link>
                  </TextureButton>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative aspect-16/10 w-full overflow-hidden rounded-xl border border-border/70 bg-muted">
                  <Image
                    src={cap.image}
                    alt={cap.title}
                    fill
                    className="object-cover"
                    sizes="(max-width: 1024px) 100vw, 50vw"
                  />
                </div>
              </div>
            </div>
          </TextureCardContent>
        </TextureCardStyled>
      ),
    }
  })

  return (
    <section
      id="ai"
      aria-labelledby="ai-capabilities-heading"
      className="relative bg-background py-16 md:py-28"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto mb-10 flex max-w-2xl flex-col items-center text-center">
          <NeumorphEyebrow className="mb-4 dark:border-border dark:bg-card dark:text-foreground dark:shadow-none">
            EigenPlot Intelligence
          </NeumorphEyebrow>
          <h2
            id="ai-capabilities-heading"
            className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
          >
            Stacked for Performance
          </h2>
          <p className="mt-4 text-pretty text-base text-muted-foreground sm:text-lg">
            Explore the AI-driven layer that turns complex mathematics into interactive visual reality.
          </p>
        </div>

        <DirectionAwareTabs tabs={tabs} />
      </div>
    </section>
  )
}

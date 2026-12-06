import Link from 'next/link'
import { TextureButton } from '@/components/ui/texture-button'
import { NeumorphEyebrow } from '@/components/ui/neumorph-eyebrow'
import {
  TextureCardStyled,
  TextureCardHeader,
  TextureCardTitle,
  TextureCardDescription,
  TextureCardContent,
  TextureCardFooter,
  TextureSeparator,
} from '@/components/ui/texture-card'
import { Check, Sparkles } from 'lucide-react'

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
  'High-Precision Engine',
  'Unlimited Project Storage',
  'Export to High-Res SVG/LaTeX',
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
      className="py-16 md:py-28 bg-background"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto flex max-w-2xl flex-col items-center space-y-4 text-center">
          <NeumorphEyebrow className="dark:border-border dark:bg-card dark:text-foreground dark:shadow-none">
            Transparent Plans
          </NeumorphEyebrow>
          <h2
            id="pricing-heading"
            className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
          >
            Power Your Research with <span className="text-primary">EigenPlot</span>
          </h2>
          <p className="text-pretty text-base text-muted-foreground sm:text-lg">
            Choose the plan that fits your analytical needs. From student explorers to professional
            research labs, we provide the computational intelligence to visualize your discoveries.
          </p>
        </div>

        <div className="mt-12 grid items-stretch gap-6 md:mt-16 md:grid-cols-3">
          {/* Student Plan */}
          <TextureCardStyled className="flex flex-col">
            <TextureCardHeader className="px-6 pt-6 pb-4">
              <TextureCardTitle className="pl-0 text-lg font-medium">Student</TextureCardTitle>
              <div className="my-3 flex items-baseline gap-1">
                <span className="text-4xl font-bold tracking-tight text-foreground">$0</span>
              </div>
              <TextureCardDescription className="pl-0 text-sm">
                Free forever for personal use
              </TextureCardDescription>
            </TextureCardHeader>

            <TextureSeparator />

            <TextureCardContent className="flex-1 py-6">
              <ul className="space-y-3 text-sm text-muted-foreground">
                {studentFeatures.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </TextureCardContent>

            <TextureCardFooter className="pt-2 pb-6">
              <TextureButton asChild variant="minimal" className="w-full text-foreground">
                <Link href="/signup">Get Started</Link>
              </TextureButton>
            </TextureCardFooter>
          </TextureCardStyled>

          {/* Pro Researcher Plan */}
          <TextureCardStyled className="relative flex flex-col border-primary/50 ring-1 ring-primary/25 shadow-xl">
            <TextureCardHeader className="px-6 pt-6 pb-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <TextureCardTitle className="pl-0 text-lg font-semibold text-primary">
                  Pro Researcher
                </TextureCardTitle>
                <NeumorphEyebrow
                  intent="primary"
                  className="mb-0 gap-1 dark:border-primary/40 dark:bg-primary/15 dark:text-primary dark:shadow-none"
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  <span>Recommended</span>
                </NeumorphEyebrow>
              </div>
              <div className="my-2 flex items-baseline gap-1">
                <span className="text-4xl font-bold tracking-tight text-foreground">$12</span>
                <span className="text-sm text-muted-foreground">/ mo</span>
              </div>
              <TextureCardDescription className="pl-0 text-sm">
                Unlock the full intelligence layer
              </TextureCardDescription>
            </TextureCardHeader>

            <TextureSeparator />

            <TextureCardContent className="flex-1 py-6">
              <ul className="space-y-3 text-sm text-foreground">
                {proFeatures.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </TextureCardContent>

            <TextureCardFooter className="pt-2 pb-6">
              <TextureButton asChild variant="primary" className="w-full">
                <Link href="/signup?plan=pro">Go Pro</Link>
              </TextureButton>
            </TextureCardFooter>
          </TextureCardStyled>

          {/* Lab / Team Plan */}
          <TextureCardStyled className="flex flex-col">
            <TextureCardHeader className="px-6 pt-6 pb-4">
              <TextureCardTitle className="pl-0 text-lg font-medium">Lab &amp; Team</TextureCardTitle>
              <div className="my-3 flex items-baseline gap-1">
                <span className="text-4xl font-bold tracking-tight text-foreground">$39</span>
                <span className="text-sm text-muted-foreground">/ mo</span>
              </div>
              <TextureCardDescription className="pl-0 text-sm">
                Up to 5 seats included
              </TextureCardDescription>
            </TextureCardHeader>

            <TextureSeparator />

            <TextureCardContent className="flex-1 py-6">
              <ul className="space-y-3 text-sm text-muted-foreground">
                {labFeatures.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </TextureCardContent>

            <TextureCardFooter className="pt-2 pb-6">
              <TextureButton asChild variant="minimal" className="w-full text-foreground">
                <Link href="/signup?plan=team">Contact Sales</Link>
              </TextureButton>
            </TextureCardFooter>
          </TextureCardStyled>
        </div>
      </div>
    </section>
  )
}

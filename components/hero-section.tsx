'use client'

import React from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, ChevronRight, LayoutDashboard, Sparkles } from 'lucide-react'
import { TextureButton } from '@/components/ui/texture-button'
import { NeumorphEyebrow } from '@/components/ui/neumorph-eyebrow'
import { TextAnimate } from '@/components/ui/text-animate'
import { AnimatedGroup } from '@/components/ui/animated-group'
import {
  TextureCardStyled,
  TextureCardContent,
} from '@/components/ui/texture-card'
import { HeroGraphPreview } from '@/components/landing/hero-graph-preview'
import { HeroHeader } from './header'

const transitionVariants = {
  item: {
    hidden: {
      opacity: 0,
      filter: 'blur(8px)',
      y: 10,
    },
    visible: {
      opacity: 1,
      filter: 'blur(0px)',
      y: 0,
      transition: {
        type: 'spring' as const,
        bounce: 0.2,
        duration: 0.85,
      },
    },
  },
}

export default function HeroSection() {
  return (
    <>
      <HeroHeader />
      <main id="main-content" className="relative overflow-hidden">
        <section aria-labelledby="hero-heading" className="relative overflow-hidden">
          {/* Hero Background Image */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            <Image
              src="/background.jpg"
              alt=""
              fill
              priority
              quality={85}
              sizes="100vw"
              className="object-cover object-center opacity-45 dark:opacity-35"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-background/75 via-background/45 to-background" />
          </div>

          <div className="relative pt-28 md:pt-36">
            <div className="mx-auto max-w-6xl px-6">
              <div className="text-center">
                <AnimatedGroup variants={transitionVariants}>
                  <Link
                    href="#ai"
                    className="inline-flex rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <NeumorphEyebrow className="mb-0 gap-2 px-3.5 py-1.5 text-xs sm:text-sm dark:border-border dark:bg-card dark:text-foreground dark:shadow-none">
                      <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
                      <span>Natural Language to Math Engine</span>
                      <ArrowRight className="size-3 text-muted-foreground" aria-hidden="true" />
                    </NeumorphEyebrow>
                  </Link>
                </AnimatedGroup>

                <div className="mx-auto mt-6 max-w-4xl lg:mt-8">
                  <h1 id="hero-heading" className="sr-only">
                    Advanced Graphing Reimagined for the AI Era
                  </h1>
                  <TextAnimate
                    text="Advanced Graphing Reimagined for the AI Era"
                    type="calmInUp"
                    aria-hidden="true"
                    className="mt-0 px-0 py-0 text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl md:text-6xl xl:text-[4.5rem] leading-[1.1]"
                  />
                </div>

                <AnimatedGroup variants={transitionVariants}>
                  <p className="mx-auto mt-5 max-w-2xl text-pretty text-base text-muted-foreground sm:text-lg">
                    EigenPlot combines high-performance mathematical rendering with intelligent analysis.
                    Plot functions, visualize complex data, and explore calculus at 60fps.
                  </p>
                </AnimatedGroup>

                <AnimatedGroup
                  variants={{
                    container: {
                      visible: {
                        transition: { staggerChildren: 0.06, delayChildren: 0.3 },
                      },
                    },
                    ...transitionVariants,
                  }}
                  className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
                >
                  <div className="w-full sm:w-auto">
                    <TextureButton asChild variant="primary" size="lg">
                      <Link
                        href="/calculator"
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap px-2"
                      >
                        <span>Open Calculator</span>
                        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                      </Link>
                    </TextureButton>
                  </div>

                  <div className="w-full sm:w-auto">
                    <TextureButton asChild variant="minimal" size="lg">
                      <Link
                        href="/dashboard"
                        className="inline-flex items-center justify-center gap-2 whitespace-nowrap px-2 text-foreground"
                      >
                        <LayoutDashboard className="size-4 shrink-0" aria-hidden="true" />
                        <span>Go to Dashboard</span>
                      </Link>
                    </TextureButton>
                  </div>
                </AnimatedGroup>
              </div>
            </div>

            {/* Interactive EigenPlot Graph Preview */}
            <AnimatedGroup variants={transitionVariants}>
              <div className="relative mt-12 px-4 sm:mt-14 md:mt-16">
                <div className="mx-auto max-w-5xl">
                  <TextureCardStyled className="bg-card/95 p-2 sm:p-3">
                    <TextureCardContent className="p-0">
                      <HeroGraphPreview />
                    </TextureCardContent>
                  </TextureCardStyled>
                </div>
              </div>
            </AnimatedGroup>
          </div>
        </section>

        {/* Social Proof / Partner Section */}
        <section aria-label="Trusted by researchers and students" className="bg-background pb-16 pt-16 md:pb-24">
          <div className="group relative m-auto max-w-5xl px-6">
            <div className="text-center">
              <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
                Built for Students, Educators &amp; Research Teams
              </p>
            </div>
            <div className="relative mt-8">
              <div className="pointer-events-none absolute inset-0 z-10 flex scale-95 items-center justify-center opacity-0 transition-all duration-300 group-hover:scale-100 group-hover:opacity-100">
                <Link
                  href="/dashboard"
                  className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-border bg-background/90 px-4 py-1.5 text-sm font-medium shadow-sm backdrop-blur-md transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>Start a new simulation</span>
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="mx-auto grid max-w-2xl grid-cols-2 items-center gap-x-12 gap-y-8 transition-all duration-300 group-hover:opacity-40 group-hover:blur-[2px] sm:grid-cols-4 sm:gap-x-16">
                <div className="flex justify-center">
                  <img className="h-5 w-fit dark:invert" src="https://html.tailus.io/blocks/customers/nvidia.svg" alt="NVIDIA" />
                </div>
                <div className="flex justify-center">
                  <img className="h-4 w-fit dark:invert" src="https://html.tailus.io/blocks/customers/github.svg" alt="GitHub" />
                </div>
                <div className="flex justify-center">
                  <img className="h-6 w-fit dark:invert" src="https://html.tailus.io/blocks/customers/openai.svg" alt="OpenAI" />
                </div>
                <div className="flex justify-center">
                  <img className="h-4 w-fit dark:invert" src="https://html.tailus.io/blocks/customers/tailwindcss.svg" alt="Tailwind CSS" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </>
  )
}

import {
  BrainCircuit,
  LineChart,
  Binary,
  SquareFunction,
  Share2,
  MousePointer2,
} from 'lucide-react'
import { NeumorphEyebrow } from '@/components/ui/neumorph-eyebrow'
import {
  TextureCardStyled,
  TextureCardHeader,
  TextureCardTitle,
  TextureCardContent,
} from '@/components/ui/texture-card'
import { TextureOverlay } from '@/components/ui/texture-overlay'

const featureItems = [
  {
    title: 'AI Semantic Input',
    description:
      'Describe complex functions in natural language. Type "show a decaying sine wave" and let our engine handle the LaTeX conversion.',
    icon: BrainCircuit,
  },
  {
    title: 'Implicit Plotting',
    description:
      'Handle complex relations like x² + y² = r² with ease. Our Marching Squares algorithm renders implicit shapes with pixel perfection.',
    icon: Binary,
  },
  {
    title: 'Real-time Analysis',
    description:
      'Instant intersection finding, root detection, and area calculation. Move sliders and watch the calculus update at 60fps.',
    icon: LineChart,
  },
  {
    title: 'Universal Sharing',
    description:
      'Pack your entire graph state into a single compressed URL. No database required for light sharing—just copy and send.',
    icon: Share2,
  },
  {
    title: 'Vector Fields',
    description:
      'Visualize direction fields and differential equations. Perfect for physics students and engineering researchers.',
    icon: SquareFunction,
  },
  {
    title: 'Precision Controls',
    description:
      'Fine-tune viewport bounds, polar coordinates, and parameter sliders with immediate visual feedback and keyboard shortcuts.',
    icon: MousePointer2,
  },
]

export default function Features() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="py-16 md:py-28 bg-background"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
          <NeumorphEyebrow className="mb-4 dark:border-border dark:bg-card dark:text-foreground dark:shadow-none">
            Core Engine
          </NeumorphEyebrow>
          <h2
            id="features-heading"
            className="text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl"
          >
            Built for Modern Mathematics
          </h2>
          <p className="mt-4 text-pretty text-base text-muted-foreground sm:text-lg">
            EigenPlot goes beyond standard calculators by combining a high-performance math engine
            with intuitive AI tools to help you visualize complex concepts instantly.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 md:mt-16">
          {featureItems.map((item) => {
            const Icon = item.icon
            return (
              <TextureCardStyled
                key={item.title}
                className="group relative h-full overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0"
              >
                <TextureOverlay texture="grid" opacity={0.08} />
                <TextureCardHeader className="relative z-10 px-6 pt-6 pb-2">
                  <div className="mb-3 inline-flex size-10 items-center justify-center rounded-xl border border-border/80 bg-muted/70 text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <TextureCardTitle className="pl-0 text-lg font-semibold">
                    {item.title}
                  </TextureCardTitle>
                </TextureCardHeader>
                <TextureCardContent className="relative z-10 pt-1 pb-6">
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </TextureCardContent>
              </TextureCardStyled>
            )
          })}
        </div>
      </div>
    </section>
  )
}

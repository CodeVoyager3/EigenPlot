import Link from 'next/link'
import Image from 'next/image'
import { Logo } from '@/components/logo'

const productLinks = [
  { title: 'Calculator', href: '/calculator' },
  { title: 'Dashboard', href: '/dashboard' },
  { title: 'Core Engine', href: '#features' },
  { title: 'AI Capabilities', href: '#ai' },
  { title: 'Pricing', href: '#pricing' },
]

const capabilityLinks = [
  { title: 'Semantic Math Input', href: '#ai' },
  { title: 'Implicit Plotting', href: '#features' },
  { title: 'Vector Fields & ODEs', href: '#features' },
  { title: 'Vision OCR Digitization', href: '#ai' },
  { title: 'Automated Regression', href: '#ai' },
]

const resourceLinks = [
  { title: 'Interactive Preview', href: '#main-content' },
  { title: 'Symbolic Pipeline', href: '#ai' },
  { title: 'Student Plan', href: '#pricing' },
  { title: 'Research Teams', href: '#pricing' },
]

const accountLinks = [
  { title: 'Log In', href: '/login' },
  { title: 'Sign Up', href: '/signup' },
  { title: 'Forgot Password', href: '/forgot-password' },
]

export default function FooterSection() {
  return (
    <footer className="relative overflow-hidden pt-28 pb-12 md:pt-36 md:pb-16">
      {/* Seamless background image matching the hero */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <Image
          src="/background.jpg"
          alt=""
          fill
          quality={85}
          sizes="100vw"
          className="object-cover object-bottom opacity-45 dark:opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/50 to-background/85" />
      </div>

      <div className="relative z-10 mx-auto max-w-6xl px-6 space-y-14">
        {/* Main Footer Grid */}
        <div className="grid grid-cols-2 gap-10 md:grid-cols-12">
          {/* Brand Column */}
          <div className="col-span-2 space-y-5 md:col-span-4">
            <Link href="/" aria-label="EigenPlot Home" className="inline-block">
              <Logo />
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">
              High-performance mathematical graphing and AI-assisted symbolic analysis.
              Designed for students, educators, and research teams.
            </p>
            <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/60 px-3 py-1 text-xs text-muted-foreground backdrop-blur-sm">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              <span>60fps Symbolic &amp; Implicit Engine</span>
            </div>
            <div className="flex items-center gap-4 pt-1">
              <Link
                href="https://x.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="X (Twitter)"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                <svg className="size-4.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M10.488 14.651L15.25 21h7l-7.858-10.478L20.93 3h-2.65l-5.117 5.886L8.75 3h-7l7.51 10.015L2.32 21h2.65zM16.25 19L5.75 5h2l10.5 14z"
                  />
                </svg>
              </Link>
              <Link
                href="https://github.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="GitHub"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                <svg className="size-4.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5c.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34c-.46-1.16-1.11-1.47-1.11-1.47c-.91-.62.07-.6.07-.6c1 .07 1.53 1.03 1.53 1.03c.87 1.52 2.34 1.07 2.91.83c.09-.65.35-1.09.63-1.34c-2.22-.25-4.55-1.11-4.55-4.92c0-1.11.38-2 1.03-2.71c-.1-.25-.45-1.29.1-2.64c0 0 .84-.27 2.75 1.02c.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02c.55 1.35.2 2.39.1 2.64c.65.71 1.03 1.6 1.03 2.71c0 3.82-2.34 4.66-4.57 4.91c.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2"
                  />
                </svg>
              </Link>
              <Link
                href="https://linkedin.com"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                <svg className="size-4.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.32 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93zM6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37z"
                  />
                </svg>
              </Link>
            </div>
          </div>

          {/* Product */}
          <div className="space-y-3.5 md:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Product
            </h3>
            <ul className="space-y-2.5 text-sm">
              {productLinks.map((link) => (
                <li key={link.title}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Capabilities */}
          <div className="space-y-3.5 md:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Capabilities
            </h3>
            <ul className="space-y-2.5 text-sm">
              {capabilityLinks.map((link) => (
                <li key={link.title}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources */}
          <div className="space-y-3.5 md:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Resources
            </h3>
            <ul className="space-y-2.5 text-sm">
              {resourceLinks.map((link) => (
                <li key={link.title}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Account */}
          <div className="space-y-3.5 md:col-span-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Account
            </h3>
            <ul className="space-y-2.5 text-sm">
              {accountLinks.map((link) => (
                <li key={link.title}>
                  <Link
                    href={link.href}
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Copyright & Mathematical Motif */}
        <div className="flex flex-col items-center justify-between gap-4 border-t border-border/40 pt-8 text-xs text-muted-foreground sm:flex-row">
          <span>© {new Date().getFullYear()} EigenPlot. All rights reserved.</span>
          <div className="flex items-center gap-6 font-mono text-[11px] text-muted-foreground/80">
            <span>∇ × F = 0</span>
            <span>·</span>
            <span>e^(iπ) + 1 = 0</span>
          </div>
        </div>
      </div>
    </footer>
  )
}

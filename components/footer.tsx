import Link from 'next/link'
import { SteppedEdge } from '@/components/landing/stepped-art'
import { EigenMark } from '@/components/logo'

const GROUPS = [
  {
    title: 'Product',
    links: [
      { title: 'Calculator', href: '/calculator' },
      { title: 'My graphs', href: '/dashboard' },
      { title: 'Pricing', href: '#pricing' },
    ],
  },
  {
    title: 'Explore',
    links: [
      { title: 'Live examples', href: '#examples' },
      { title: 'Features', href: '#features' },
      { title: 'Status', href: '/status' },
    ],
  },
  {
    title: 'Account',
    links: [
      { title: 'Sign in', href: '/login' },
      { title: 'Create account', href: '/signup' },
    ],
  },
]

export default function FooterSection() {
  return (
    <footer className="rc-footer">
      <div className="rc-footer-bg" aria-hidden="true" />
      <div className="rc-footer-scrim" aria-hidden="true" />
      <SteppedEdge className="absolute -top-px left-1/2 h-24 w-[2688px] max-w-none -translate-x-1/2 text-[#fbfaf7]" />
      <div className="rc-container relative z-10">
        <div className="grid gap-10 md:grid-cols-[2fr_3fr]">
          <div>
            <p className="flex items-center gap-2.5 text-base font-semibold tracking-[0.12em]">
              <EigenMark className="size-8" aria-hidden="true" />
              EIGENPLOT
            </p>
            <p className="mt-4 max-w-xs text-base leading-relaxed text-white/90">
              Graph the math. Skip the busywork.
            </p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {GROUPS.map((group) => (
              <div key={group.title}>
                <h2 className="text-sm font-semibold">{group.title}</h2>
                <ul className="mt-2">
                  {group.links.map((link) => (
                    <li key={link.title}>
                      <Link
                        href={link.href}
                        className="inline-flex min-h-10 items-center rounded text-[15px] text-white/90 underline-offset-4 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      >
                        {link.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <p className="mt-12 border-t border-white/25 pt-6 text-sm text-white/90">
          © {new Date().getFullYear()} EigenPlot
        </p>
      </div>
    </footer>
  )
}

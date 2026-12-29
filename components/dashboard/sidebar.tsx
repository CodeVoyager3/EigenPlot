'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChartSpline, LayoutGrid, Menu, X } from 'lucide-react'
import { SignedIn, SignedOut, useAuth, UserButton } from '@clerk/nextjs'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Logo, LogoIcon } from '@/components/logo'
import { getRecentProjects, type RecentProjectItem } from '@/app/dashboard/actions'
import { useHydrated } from '@/hooks/use-hydrated'
import { cn } from '@/lib/utils'

const LINKS = [
  { href: '/dashboard', label: 'My graphs', short: 'Graphs', icon: LayoutGrid },
  { href: '/calculator', label: 'Calculator', short: 'Calculator', icon: ChartSpline },
]

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] focus-visible:ring-offset-1'

function Account() {
  const hydrated = useHydrated()
  const { isLoaded } = useAuth()
  if (!hydrated || !isLoaded) return <div className="size-8 rounded-full bg-[#eef1f6]" />
  return (
    <SignedIn>
      <UserButton appearance={{ elements: { userButtonAvatarBox: 'h-8 w-8' } }} />
    </SignedIn>
  )
}

function SignInLink({ className }: { className?: string }) {
  if (!useHydrated()) return null
  return (
    <SignedOut>
      <Link
        href="/login"
        className={cn(
          'inline-flex h-10 items-center justify-center rounded-lg border border-[#c3cad8] px-3 text-sm font-medium text-[#0a0a0a] hover:bg-[#f1f4f9]',
          focusRing,
          className
        )}
      >
        Sign in
      </Link>
    </SignedOut>
  )
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  return (
    <ul className="space-y-1">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active = pathname === href
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                focusRing,
                active ? 'bg-[#e6eefa] text-[#0a0a0a]' : 'text-[#374151] hover:bg-[#f1f4f9]'
              )}
            >
              <Icon className="size-[18px] text-[#3b588c]" aria-hidden="true" />
              {label}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function RecentProjects({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const [recent, setRecent] = useState<RecentProjectItem[]>([])

  useEffect(() => {
    let active = true
    getRecentProjects(6)
      .then((items) => active && setRecent(items))
      .catch(() => {}) // the shortcut list is optional; the dashboard reports real errors
    return () => {
      active = false
    }
  }, [pathname])

  if (recent.length === 0) return null
  return (
    <div>
      <h2 className="px-3 pb-1.5 text-xs font-medium text-[#5b6577]">Recent</h2>
      <ul className="space-y-0.5">
        {recent.map((project) => {
          const href = `/dashboard/${project.id}`
          const active = pathname === href
          return (
            <li key={project.id}>
              <Link
                href={href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors',
                  focusRing,
                  active ? 'bg-[#e6eefa] font-medium' : 'text-[#374151] hover:bg-[#f1f4f9]'
                )}
              >
                <span
                  aria-hidden="true"
                  className="mx-1 size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: project.primaryColor ?? '#c3cad8' }}
                />
                <span className="truncate">{project.name}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Menu button and slide-over used below the `lg` breakpoint. */
export function MobileNav() {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label="Open menu"
        className={cn(
          'grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-[#f1f4f9] lg:hidden',
          focusRing
        )}
      >
        <Menu className="size-5" aria-hidden="true" />
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="top-0 left-0 flex h-dvh w-72 max-w-[85vw] translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-y-0 border-l-0 p-0 data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left motion-reduce:animate-none"
      >
        <DialogTitle className="sr-only">Menu</DialogTitle>
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#e5e8ef] pr-1.5 pl-4">
          <Link href="/" onClick={close} aria-label="EigenPlot home" className={cn('rounded-md', focusRing)}>
            <Logo />
          </Link>
          <DialogClose
            aria-label="Close menu"
            className={cn('grid size-11 cursor-pointer place-items-center rounded-lg hover:bg-[#f1f4f9]', focusRing)}
          >
            <X className="size-5" aria-hidden="true" />
          </DialogClose>
        </div>
        <nav aria-label="Workspace" className="flex-1 space-y-6 overflow-y-auto p-3">
          <NavLinks onNavigate={close} />
          <RecentProjects onNavigate={close} />
        </nav>
        <div className="flex items-center gap-3 border-t border-[#e5e8ef] p-4">
          <Account />
          <SignInLink className="flex-1" />
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Desktop navigation. It never changes width by itself, so it cannot cover the work beside it. */
export function Sidebar({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname()

  if (compact) {
    return (
      <nav
        aria-label="Workspace"
        className="hidden w-[76px] shrink-0 flex-col items-center gap-1 border-r border-[#e5e8ef] bg-white py-2 lg:flex"
      >
        <Link
          href="/"
          aria-label="EigenPlot home"
          className={cn('mb-2 grid size-11 place-items-center rounded-lg hover:bg-[#f1f4f9]', focusRing)}
        >
          <LogoIcon className="size-7" />
        </Link>
        {LINKS.map(({ href, short, icon: Icon }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex w-[68px] flex-col items-center gap-1 rounded-lg py-2 text-[11.5px] font-medium',
                focusRing,
                active ? 'bg-[#e6eefa] text-[#0a0a0a]' : 'text-[#374151] hover:bg-[#f1f4f9]'
              )}
            >
              <Icon className="size-5 text-[#3b588c]" aria-hidden="true" />
              {short}
            </Link>
          )
        })}
        <div className="mt-auto pb-1">
          <Account />
          <SignInLink className="px-2 text-xs" />
        </div>
      </nav>
    )
  }

  return (
    <nav
      aria-label="Workspace"
      className="hidden w-60 shrink-0 flex-col border-r border-[#e5e8ef] bg-white lg:flex"
    >
      <div className="flex h-16 items-center px-5">
        <Link href="/" aria-label="EigenPlot home" className={cn('rounded-md', focusRing)}>
          <Logo />
        </Link>
      </div>
      <div className="flex-1 space-y-7 overflow-y-auto px-3 py-2">
        <NavLinks />
        <RecentProjects />
      </div>
      <div className="flex h-16 items-center px-5">
        <Account />
        <SignInLink />
      </div>
    </nav>
  )
}

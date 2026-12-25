'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Folder,
  Grid2x2,
  Layers,
  PanelsTopLeft,
  Sparkle,
} from '@keyline-icons/react'
import { SignedIn, UserButton, ClerkLoading } from '@clerk/nextjs'
import { Logo, LogoIcon } from '@/components/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { cn } from '@/components/panelo-ui/lib/utils'

interface SidebarProps {
  collapsed?: boolean
}

const navRowBase =
  'group/row relative mx-auto flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg text-[13.5px] font-medium text-foreground/80 transition-[background-color,color,width] duration-150 ease-out hover:bg-foreground/[0.045] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:w-full group-hover:justify-start group-hover:px-2.5 group-focus-within:w-full group-focus-within:justify-start group-focus-within:px-2.5'

const navRowActive =
  'bg-foreground/[0.065] text-foreground font-semibold hover:bg-foreground/[0.065]'

export function Sidebar({ collapsed = false }: SidebarProps) {
  const pathname = usePathname()

  const isProjects =
    pathname === '/dashboard' || pathname.startsWith('/dashboard/')
  const isCalculator = pathname === '/calculator'

  return (
    <aside
      aria-label="Workspace sidebar"
      aria-hidden={collapsed || undefined}
      className={cn(
        'relative z-30 flex h-full shrink-0 flex-col overflow-hidden border-r border-border/80 bg-sidebar/95 backdrop-blur-xl transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none',
        collapsed
          ? 'pointer-events-none w-0 border-r-0 opacity-0'
          : 'group w-16 hover:w-56 focus-within:w-56'
      )}
    >
      {/* Workspace Brand Header */}
      <div className="flex h-14 shrink-0 items-center justify-center border-b border-[var(--hairline)] transition-all duration-200 group-hover:justify-start group-hover:px-3.5 group-focus-within:justify-start group-focus-within:px-3.5">
        <Link
          href="/"
          aria-label="EigenPlot Home"
          className="flex w-full items-center justify-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:justify-start group-focus-within:justify-start"
        >
          <div className="flex size-8 shrink-0 items-center justify-center group-hover:hidden group-focus-within:hidden">
            <LogoIcon className="size-7 text-primary" />
          </div>
          <div className="hidden group-hover:block group-focus-within:block">
            <Logo className="h-7 w-auto" />
          </div>
        </Link>
      </div>

      {/* Primary Navigation */}
      <nav
        aria-label="Workspace navigation"
        className="flex flex-1 flex-col gap-5 overflow-y-auto px-2.5 py-4"
      >
        <div className="space-y-1">
          <div className="hidden px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground uppercase group-hover:block group-focus-within:block">
            Workspace
          </div>

          <Link
            href="/dashboard"
            aria-current={isProjects ? 'page' : undefined}
            className={cn(navRowBase, isProjects && navRowActive)}
          >
            <PanelsTopLeft className="size-4 shrink-0 text-foreground/75" aria-hidden="true" />
            <span className="pointer-events-none absolute left-10 whitespace-nowrap opacity-0 transition-opacity duration-150 group-hover:static group-hover:ml-2.5 group-hover:opacity-100 group-focus-within:static group-focus-within:ml-2.5 group-focus-within:opacity-100">
              Projects
            </span>
          </Link>

          <Link
            href="/calculator"
            aria-current={isCalculator ? 'page' : undefined}
            className={cn(navRowBase, isCalculator && navRowActive)}
          >
            <Grid2x2 className="size-4 shrink-0 text-foreground/75" aria-hidden="true" />
            <span className="pointer-events-none absolute left-10 whitespace-nowrap opacity-0 transition-opacity duration-150 group-hover:static group-hover:ml-2.5 group-hover:opacity-100 group-focus-within:static group-focus-within:ml-2.5 group-focus-within:opacity-100">
              Graphing Studio
            </span>
          </Link>
        </div>

        {/* Panelo-style Spaces Section */}
        <div className="hidden space-y-1 group-hover:block group-focus-within:block">
          <div className="px-2.5 pb-1 text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Quick Spaces
          </div>
          <Link href="/calculator" className={navRowBase}>
            <span
              aria-hidden="true"
              className="grid size-4 shrink-0 place-items-center rounded-[4.5px] bg-[var(--tone-blue-solid)] text-white"
            >
              <Layers className="size-2.5" strokeWidth={2.4} />
            </span>
            <span className="ml-2.5 truncate">Calculus &amp; Roots</span>
          </Link>
          <Link href="/calculator" className={navRowBase}>
            <span
              aria-hidden="true"
              className="grid size-4 shrink-0 place-items-center rounded-[4.5px] bg-[var(--tone-violet-solid)] text-white"
            >
              <Sparkle className="size-2.5" strokeWidth={2.4} />
            </span>
            <span className="ml-2.5 truncate">AI Plotter</span>
          </Link>
          <Link href="/dashboard" className={navRowBase}>
            <span
              aria-hidden="true"
              className="grid size-4 shrink-0 place-items-center rounded-[4.5px] bg-[var(--tone-green-solid)] text-white"
            >
              <Folder className="size-2.5" strokeWidth={2.4} />
            </span>
            <span className="ml-2.5 truncate">Saved Graphs</span>
          </Link>
        </div>
      </nav>

      {/* Footer: Theme & Account */}
      <div className="shrink-0 space-y-1.5 border-t border-[var(--hairline)] p-2.5">
        <div className="flex items-center justify-center rounded-lg px-1 py-1 group-hover:justify-between group-hover:px-2.5 group-focus-within:justify-between group-focus-within:px-2.5">
          <span className="hidden text-xs font-medium text-muted-foreground group-hover:inline group-focus-within:inline">
            Appearance
          </span>
          <ThemeToggle />
        </div>

        <div className="flex justify-center group-hover:justify-start group-focus-within:justify-start">
          <div className="flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-lg p-1.5 transition-colors hover:bg-foreground/[0.04] group-hover:justify-start group-focus-within:justify-start">
            <SignedIn>
              <UserButton
                showName={false}
                appearance={{
                  elements: {
                    userButtonAvatarBox: 'h-7 w-7',
                  },
                }}
              />
            </SignedIn>
            <ClerkLoading>
              <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-muted" />
            </ClerkLoading>

            <div className="hidden min-w-0 flex-col group-hover:flex group-focus-within:flex">
              <span className="truncate text-[13px] font-medium text-foreground">Account</span>
              <span className="truncate text-[11px] text-muted-foreground">Profile &amp; billing</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

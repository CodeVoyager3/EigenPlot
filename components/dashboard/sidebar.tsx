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
import { cn } from '@/components/panelo-ui/lib/utils'

interface SidebarProps {
  collapsed?: boolean
}

const navRowBase =
  'group/row relative mx-auto flex h-9 w-9 items-center justify-center overflow-hidden rounded-lg text-[13.5px] font-medium text-[#4b5563] transition-[background-color,color,width] duration-150 ease-out hover:bg-[#f7f9fc] hover:text-[#0a0a0a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] group-hover:w-full group-hover:justify-start group-hover:px-2.5 group-focus-within:w-full group-focus-within:justify-start group-focus-within:px-2.5'

const navRowActive =
  'bg-[#eef4fc] text-[#0a0a0a] font-semibold hover:bg-[#eef4fc]'

export function Sidebar({ collapsed = false }: SidebarProps) {
  const pathname = usePathname()

  const isProjects =
    pathname === '/dashboard' || pathname.startsWith('/dashboard/')
  const isCalculator = pathname === '/calculator'

  return (
    <div
      aria-hidden={collapsed || undefined}
      className={cn(
        'relative z-40 h-full shrink-0 transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none',
        collapsed ? 'pointer-events-none w-0 opacity-0' : 'w-16'
      )}
    >
      <aside
        aria-label="Workspace sidebar"
        className={cn(
          'group absolute inset-y-0 left-0 flex h-full flex-col overflow-hidden border-r border-[#e5e8ef] bg-white transition-[width,box-shadow] duration-200 ease-out motion-reduce:transition-none',
          collapsed
            ? 'w-0 border-r-0'
            : 'w-16 hover:w-56 hover:shadow-[12px_0_28px_-14px_rgba(10,10,10,0.16)] focus-within:w-56 focus-within:shadow-[12px_0_28px_-14px_rgba(10,10,10,0.16)]'
        )}
      >
      {/* Workspace Brand Header */}
      <div className="flex h-14 shrink-0 items-center justify-center border-b border-[#e5e8ef] transition-all duration-200 group-hover:justify-start group-hover:px-3.5 group-focus-within:justify-start group-focus-within:px-3.5">
        <Link
          href="/"
          aria-label="EigenPlot Home"
          className="flex w-full items-center justify-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] group-hover:justify-start group-focus-within:justify-start"
        >
          <div className="flex size-8 shrink-0 items-center justify-center group-hover:hidden group-focus-within:hidden">
            <LogoIcon className="size-7 text-[#0a0a0a]" />
          </div>
          <div className="hidden group-hover:block group-focus-within:block">
            <Logo className="h-7 w-auto" />
          </div>
        </Link>
      </div>

      {/* Primary Navigation */}
      <nav
        aria-label="Workspace navigation"
        className="flex flex-1 flex-col gap-6 overflow-y-auto px-2.5 py-4"
      >
        <div className="space-y-1">
          <div className="hidden px-2.5 pb-1 text-[10.5px] font-medium tracking-wider text-[#8a94a6] uppercase group-hover:block group-focus-within:block">
            Workspace
          </div>

          <Link
            href="/dashboard"
            aria-current={isProjects ? 'page' : undefined}
            className={cn(navRowBase, isProjects && navRowActive)}
          >
            <PanelsTopLeft
              className={cn(
                'size-4 shrink-0',
                isProjects ? 'text-[#3b588c]' : 'text-[#6b7280]'
              )}
              aria-hidden="true"
            />
            <span className="pointer-events-none absolute left-10 whitespace-nowrap opacity-0 transition-opacity duration-150 group-hover:static group-hover:ml-2.5 group-hover:opacity-100 group-focus-within:static group-focus-within:ml-2.5 group-focus-within:opacity-100">
              Projects
            </span>
          </Link>

          <Link
            href="/calculator"
            aria-current={isCalculator ? 'page' : undefined}
            className={cn(navRowBase, isCalculator && navRowActive)}
          >
            <Grid2x2
              className={cn(
                'size-4 shrink-0',
                isCalculator ? 'text-[#3b588c]' : 'text-[#6b7280]'
              )}
              aria-hidden="true"
            />
            <span className="pointer-events-none absolute left-10 whitespace-nowrap opacity-0 transition-opacity duration-150 group-hover:static group-hover:ml-2.5 group-hover:opacity-100 group-focus-within:static group-focus-within:ml-2.5 group-focus-within:opacity-100">
              Graphing Studio
            </span>
          </Link>
        </div>

        {/* Quick Spaces */}
        <div className="hidden space-y-1 group-hover:block group-focus-within:block">
          <div className="px-2.5 pb-1 text-[10.5px] font-medium tracking-wider text-[#8a94a6] uppercase">
            Quick Spaces
          </div>
          <Link href="/calculator" className={navRowBase}>
            <span
              aria-hidden="true"
              className="grid size-4 shrink-0 place-items-center rounded-[4px] bg-[#3b588c] text-white"
            >
              <Layers className="size-2.5" strokeWidth={2.4} />
            </span>
            <span className="ml-2.5 truncate">Calculus &amp; Roots</span>
          </Link>
          <Link href="/calculator" className={navRowBase}>
            <span
              aria-hidden="true"
              className="grid size-4 shrink-0 place-items-center rounded-[4px] bg-[#dd6f86] text-white"
            >
              <Sparkle className="size-2.5" strokeWidth={2.4} />
            </span>
            <span className="ml-2.5 truncate">AI Plotter</span>
          </Link>
          <Link href="/dashboard" className={navRowBase}>
            <span
              aria-hidden="true"
              className="grid size-4 shrink-0 place-items-center rounded-[4px] bg-[#0a0a0a] text-white"
            >
              <Folder className="size-2.5" strokeWidth={2.4} />
            </span>
            <span className="ml-2.5 truncate">Saved Graphs</span>
          </Link>
        </div>
      </nav>

      {/* Footer: Account */}
      <div className="shrink-0 border-t border-[#e5e8ef] p-2.5">
        <div className="flex justify-center group-hover:justify-start group-focus-within:justify-start">
          <div className="flex w-full items-center justify-center gap-2.5 overflow-hidden rounded-lg p-1.5 transition-colors hover:bg-[#f7f9fc] group-hover:justify-start group-focus-within:justify-start">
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
              <div className="h-7 w-7 shrink-0 animate-pulse rounded-full bg-[#eef1f6]" />
            </ClerkLoading>

            <div className="hidden min-w-0 flex-col group-hover:flex group-focus-within:flex">
              <span className="truncate text-[13px] font-medium text-[#0a0a0a]">
                Account
              </span>
              <span className="truncate text-[11px] text-[#8a94a6]">
                Profile &amp; billing
              </span>
            </div>
          </div>
        </div>
      </div>
      </aside>
    </div>
  )
}

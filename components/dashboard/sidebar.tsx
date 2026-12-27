'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Grid2x2,
  PanelsTopLeft,
} from '@keyline-icons/react'
import { Menu, X } from 'lucide-react'
import { SignedIn, UserButton, ClerkLoading } from '@clerk/nextjs'
import { Logo, LogoIcon } from '@/components/logo'
import {
  getRecentProjects,
  type RecentProjectItem,
} from '@/app/dashboard/actions'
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
  const [recentProjects, setRecentProjects] = useState<RecentProjectItem[]>([])
  const [loaded, setLoaded] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const isProjects = pathname === '/dashboard'
  const isCalculator = pathname === '/calculator'

  useEffect(() => {
    let active = true
    getRecentProjects(5).then((items) => {
      if (!active) return
      setRecentProjects(items)
      setLoaded(true)
    })
    return () => {
      active = false
    }
  }, [pathname])

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

  const renderRecentList = (onNavigate?: () => void) => (
    <SignedIn>
      <div className="space-y-1">
        <div className="flex items-center justify-between px-2.5 pb-1">
          <span className="text-[10.5px] font-medium tracking-wider text-[#8a94a6] uppercase">
            Recent Projects
          </span>
          {recentProjects.length > 0 && (
            <span className="font-mono text-[10px] tabular-nums text-[#8a94a6]">
              {recentProjects.length}
            </span>
          )}
        </div>

        {!loaded ? (
          <div className="space-y-1.5 px-2.5 pt-1">
            <div className="h-5 w-4/5 animate-pulse rounded bg-[#f1f5f9]" />
            <div className="h-5 w-3/5 animate-pulse rounded bg-[#f1f5f9]" />
          </div>
        ) : recentProjects.length === 0 ? (
          <p className="px-2.5 py-1.5 text-xs text-[#8a94a6]">
            No saved projects yet.
          </p>
        ) : (
          <ul className="space-y-0.5" role="list">
            {recentProjects.map((project) => {
              const href = `/dashboard/${project.id}`
              const isActive = pathname === href
              return (
                <li key={project.id}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] lg:h-8',
                      isActive
                        ? 'bg-[#eef4fc] font-medium text-[#0a0a0a]'
                        : 'text-[#4b5563] hover:bg-[#f7f9fc] hover:text-[#0a0a0a]'
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="size-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: project.primaryColor ?? '#cbd5e1',
                      }}
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {project.name}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-[#94a3b8]">
                      {project.equationCount}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </SignedIn>
  )

  return (
    <>
      {/* Mobile & Tablet Top Navigation Bar (< lg) */}
      {!collapsed && (
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-[#e5e8ef] bg-white px-3 lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open workspace navigation"
              aria-expanded={mobileOpen}
              aria-controls="mobile-workspace-drawer"
              className="grid size-11 cursor-pointer place-items-center rounded-lg text-[#0a0a0a] transition-colors hover:bg-[#f7f9fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]"
            >
              <Menu className="size-5" aria-hidden="true" />
            </button>
            <Link
              href="/"
              aria-label="EigenPlot Home"
              className="inline-flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]"
            >
              <Logo className="h-6 w-auto" />
            </Link>
          </div>

          <div className="pr-1">
            <SignedIn>
              <UserButton
                showName={false}
                appearance={{
                  elements: {
                    userButtonAvatarBox: 'h-8 w-8',
                  },
                }}
              />
            </SignedIn>
            <ClerkLoading>
              <div className="h-8 w-8 animate-pulse rounded-full bg-[#eef1f6]" />
            </ClerkLoading>
          </div>
        </header>
      )}

      {/* Mobile & Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
          id="mobile-workspace-drawer"
        >
          <div
            className="fixed inset-0 bg-[#0a0a0a]/35 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col border-r border-[#e5e8ef] bg-white shadow-xl">
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#e5e8ef] px-4">
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                aria-label="EigenPlot Home"
                className="inline-flex items-center"
              >
                <Logo className="h-6 w-auto" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close workspace navigation"
                className="grid size-10 cursor-pointer place-items-center rounded-lg text-[#4b5563] hover:bg-[#f7f9fc] hover:text-[#0a0a0a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <nav
              aria-label="Mobile workspace links"
              className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4"
            >
              <div className="space-y-1">
                <div className="px-2.5 pb-1 text-[10.5px] font-medium tracking-wider text-[#8a94a6] uppercase">
                  Workspace
                </div>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  aria-current={isProjects ? 'page' : undefined}
                  className={cn(
                    'flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]',
                    isProjects
                      ? 'bg-[#eef4fc] font-semibold text-[#0a0a0a]'
                      : 'text-[#4b5563] hover:bg-[#f7f9fc] hover:text-[#0a0a0a]'
                  )}
                >
                  <PanelsTopLeft
                    className={cn('size-4', isProjects ? 'text-[#3b588c]' : 'text-[#6b7280]')}
                    aria-hidden="true"
                  />
                  <span>Projects</span>
                </Link>
                <Link
                  href="/calculator"
                  onClick={() => setMobileOpen(false)}
                  aria-current={isCalculator ? 'page' : undefined}
                  className={cn(
                    'flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]',
                    isCalculator
                      ? 'bg-[#eef4fc] font-semibold text-[#0a0a0a]'
                      : 'text-[#4b5563] hover:bg-[#f7f9fc] hover:text-[#0a0a0a]'
                  )}
                >
                  <Grid2x2
                    className={cn('size-4', isCalculator ? 'text-[#3b588c]' : 'text-[#6b7280]')}
                    aria-hidden="true"
                  />
                  <span>Graphing Studio</span>
                </Link>
              </div>

              {renderRecentList(() => setMobileOpen(false))}
            </nav>

            <div className="shrink-0 border-t border-[#e5e8ef] p-3">
              <div className="flex items-center gap-3 rounded-lg p-2">
                <SignedIn>
                  <UserButton showName={false} />
                </SignedIn>
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-[#0a0a0a]">Account</div>
                  <div className="truncate text-xs text-[#8a94a6]">Profile &amp; billing</div>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Fixed Rail with Overlay Hover Expansion (lg+) */}
      <div
        aria-hidden={collapsed || undefined}
        className={cn(
          'relative z-40 hidden h-full shrink-0 transition-[width,opacity] duration-200 ease-out motion-reduce:transition-none lg:block',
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

            <div className="hidden group-hover:block group-focus-within:block">
              {renderRecentList()}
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
    </>
  )
}

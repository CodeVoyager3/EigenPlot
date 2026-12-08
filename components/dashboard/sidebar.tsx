'use client'

import { Calculator, Folder, type LucideIcon } from 'lucide-react'
import { Separator } from '@/components/ui/separator'
import { SignedIn, UserButton, ClerkLoading } from '@clerk/nextjs'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Logo, LogoIcon } from '@/components/logo'
import { ThemeToggle } from '@/components/theme-toggle'
import { cn } from '@/lib/utils'

interface SidebarProps {
  collapsed?: boolean
}

export function Sidebar({ collapsed = false }: SidebarProps) {
  const pathname = usePathname()

  return (
    <aside
      aria-label="Sidebar navigation"
      aria-hidden={collapsed || undefined}
      className={cn(
        'relative z-30 flex h-full shrink-0 flex-col overflow-hidden border-r border-border bg-card/85 backdrop-blur-xl transition-all duration-200 ease-out motion-reduce:transition-none',
        collapsed
          ? 'w-0 border-r-0 opacity-0 pointer-events-none'
          : 'w-16 hover:w-56 focus-within:w-56 group'
      )}
    >
      {/* Logo Area */}
      <div className="flex h-16 items-center justify-center border-b border-border/60 transition-all duration-200 group-hover:justify-start group-hover:px-4 group-focus-within:justify-start group-focus-within:px-4">
        <Link
          href="/"
          aria-label="EigenPlot Home"
          className="flex w-full items-center justify-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:justify-start group-focus-within:justify-start"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center group-hover:hidden group-focus-within:hidden">
            <LogoIcon className="h-8 w-8 text-primary" />
          </div>
          <div className="hidden group-hover:block group-focus-within:block">
            <Logo className="h-8 w-auto" uniColor={true} />
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <nav
        aria-label="Dashboard sections"
        className="flex flex-1 flex-col items-center space-y-2 px-2.5 py-4 transition-all duration-200 group-hover:items-stretch group-focus-within:items-stretch"
      >
        <NavItem
          icon={Folder}
          label="Projects"
          href="/dashboard"
          active={pathname === '/dashboard' || pathname.startsWith('/dashboard/')}
        />
        <NavItem
          icon={Calculator}
          label="Calculator"
          href="/calculator"
          active={pathname === '/calculator'}
        />
      </nav>

      <Separator className="bg-border/60" />

      {/* Theme & User Profile */}
      <div className="flex flex-col gap-2 p-2.5">
        <div className="flex items-center justify-center group-hover:justify-between group-hover:px-2 group-focus-within:justify-between group-focus-within:px-2">
          <span className="hidden text-xs font-medium text-muted-foreground group-hover:inline group-focus-within:inline">
            Theme
          </span>
          <ThemeToggle />
        </div>

        <div className="flex justify-center group-hover:justify-start group-focus-within:justify-start">
          <div className="flex items-center gap-3 overflow-hidden whitespace-nowrap rounded-xl p-1.5 transition-colors hover:bg-muted/60">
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
              <div className="h-8 w-8 shrink-0 animate-pulse rounded-full bg-muted" />
            </ClerkLoading>

            <div className="hidden flex-col opacity-0 transition-opacity duration-200 group-hover:flex group-hover:opacity-100 group-focus-within:flex group-focus-within:opacity-100">
              <span className="text-sm font-medium text-foreground">Account</span>
              <span className="text-xs text-muted-foreground">Manage settings</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}

function NavItem({
  icon: Icon,
  label,
  active = false,
  href = '#',
}: {
  icon: LucideIcon
  label: string
  active?: boolean
  href?: string
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group/item relative mx-auto flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        'group-hover:w-full group-hover:justify-start group-hover:px-3 group-focus-within:w-full group-focus-within:justify-start group-focus-within:px-3',
        active
          ? 'bg-primary text-primary-foreground shadow-sm'
          : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground'
      )}
    >
      <Icon
        className={cn(
          'h-5 w-5 shrink-0 transition-transform duration-200',
          !active && 'group-hover/item:scale-105'
        )}
        aria-hidden="true"
      />
      <span className="absolute left-12 whitespace-nowrap text-sm font-medium opacity-0 transition-all duration-200 group-hover:static group-hover:ml-3 group-hover:opacity-100 group-focus-within:static group-focus-within:ml-3 group-focus-within:opacity-100">
        {label}
      </span>
    </Link>
  )
}

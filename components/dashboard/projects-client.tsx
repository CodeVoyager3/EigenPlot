'use client'

import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowUpDown,
  ChevronRight,
  CircleCheck,
  CirclePlus,
  Folder,
  Grid2x2,
  List,
  MoreHorizontal,
  PanelsTopLeft,
  Search,
  SlidersHorizontal,
  Sparkle,
  Table as TableIcon,
  X,
} from '@keyline-icons/react'
import { Pencil, Trash2, ArrowUpRight, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input as PaneloInput } from '@/components/panelo-ui/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/panelo-ui/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { createProject, deleteProject, renameProject } from '@/app/dashboard/actions'
import { cn } from '@/components/panelo-ui/lib/utils'

export interface DashboardProjectItem {
  id: string
  name: string
  updatedAt: string
  equationCount: number
  equations: {
    id: string
    expression: string
    color: string
  }[]
}

interface ProjectsClientProps {
  projects: DashboardProjectItem[]
}

type ViewMode = 'overview' | 'list' | 'table'
type FilterTab = 'all' | 'active' | 'empty'
type SortKey = 'updated' | 'name' | 'equations'

function formatRelativeDate(iso: string): string {
  const date = new Date(iso)
  const diffMs = Date.now() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`
  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function ProjectsClient({ projects }: ProjectsClientProps) {
  const router = useRouter()
  const searchInputRef = useRef<HTMLInputElement>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('overview')
  const [filterTab, setFilterTab] = useState<FilterTab>('all')
  const [sortBy, setSortBy] = useState<SortKey>('updated')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  // Create dialog state
  const [createOpen, setCreateOpen] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [isCreating, startCreating] = useTransition()

  // Rename dialog state
  const [renameTarget, setRenameTarget] = useState<DashboardProjectItem | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [isRenaming, startRenaming] = useTransition()

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<DashboardProjectItem | null>(null)
  const [isDeleting, startDeleting] = useTransition()

  // Panelo keyboard shortcut: Cmd/Ctrl+K or '/' focuses search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
      } else if (!isTyping && e.key === '/') {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const totalEquations = useMemo(
    () => projects.reduce((sum, p) => sum + p.equationCount, 0),
    [projects]
  )

  const activeProjectsCount = useMemo(
    () => projects.filter((p) => p.equationCount > 0).length,
    [projects]
  )

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = projects.filter((p) => {
      if (filterTab === 'active' && p.equationCount === 0) return false
      if (filterTab === 'empty' && p.equationCount > 0) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.equations.some((eq) => eq.expression.toLowerCase().includes(q))
      )
    })

    const dir = sortDir === 'asc' ? 1 : -1
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * dir
      if (sortBy === 'equations') return (a.equationCount - b.equationCount) * dir
      return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * dir
    })
  }, [projects, searchQuery, filterTab, sortBy, sortDir])

  const toggleTableSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortBy(key)
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  const handleCreateSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!newProjectName.trim() || isCreating) return
    const formData = new FormData()
    formData.set('name', newProjectName.trim())
    startCreating(async () => {
      await createProject(formData)
      setCreateOpen(false)
      setNewProjectName('')
    })
  }

  const handleRenameSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!renameTarget || !renameValue.trim() || isRenaming) return
    startRenaming(async () => {
      await renameProject(renameTarget.id, renameValue.trim())
      setRenameTarget(null)
      setRenameValue('')
      router.refresh()
    })
  }

  const handleDeleteConfirm = () => {
    if (!deleteTarget || isDeleting) return
    startDeleting(async () => {
      await deleteProject(deleteTarget.id)
      setDeleteTarget(null)
      router.refresh()
    })
  }

  const renderActionsMenu = (project: DashboardProjectItem) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${project.name}`}
          className="grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/${project.id}`} className="flex items-center gap-2">
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
            <span>Open Studio</span>
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            setRenameTarget(project)
            setRenameValue(project.name)
          }}
          className="flex items-center gap-2"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
          <span>Rename</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => setDeleteTarget(project)}
          className="flex items-center gap-2 text-destructive focus:text-destructive"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          <span>Delete</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <div className="flex h-full flex-col">
      {/* Panelo Top Breadcrumb Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--hairline)] bg-background/80 px-6 backdrop-blur-md">
        <div className="flex items-center gap-2 text-[13.5px]">
          <span className="text-muted-foreground">Workspace</span>
          <ChevronRight className="size-3.5 text-muted-foreground/60" aria-hidden="true" />
          <span className="font-semibold text-foreground">Projects</span>
          <span className="ml-1 rounded-md border border-[var(--hairline)] bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
            {projects.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="h-8 gap-1.5 rounded-lg text-xs">
            <Link href="/calculator">
              <Grid2x2 className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Open Studio</span>
            </Link>
          </Button>

          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button type="button" size="sm" className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs">
                <CirclePlus className="size-3.5" aria-hidden="true" />
                <span>New Project</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <form onSubmit={handleCreateSubmit}>
                <DialogHeader>
                  <DialogTitle>Create New Project</DialogTitle>
                  <DialogDescription>
                    Give your mathematical simulation workspace a name.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-2 py-5">
                  <Label htmlFor="project-name-input">Project name</Label>
                  <PaneloInput
                    id="project-name-input"
                    name="name"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder="e.g., Orbital Mechanics"
                    required
                    autoFocus
                  />
                </div>
                <DialogFooter className="gap-2 sm:gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isCreating || !newProjectName.trim()}
                  >
                    {isCreating ? 'Creating...' : 'Create Project'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      {/* Scrollable Workspace Content */}
      <div className="flex-1 overflow-y-auto px-6 py-6">
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Panelo KPI Stat Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Total Projects</span>
                <span className="grid size-6 place-items-center rounded-md border border-[var(--tone-blue-border)] bg-[var(--tone-blue-bg)] text-[var(--tone-blue-fg)]">
                  <Folder className="size-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {projects.length}
                </span>
                <span className="text-xs text-muted-foreground">workspaces</span>
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Plotted Equations</span>
                <span className="grid size-6 place-items-center rounded-md border border-[var(--tone-violet-border)] bg-[var(--tone-violet-bg)] text-[var(--tone-violet-fg)]">
                  <Sparkle className="size-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {totalEquations}
                </span>
                <span className="text-xs text-muted-foreground">expressions saved</span>
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Active Graphs</span>
                <span className="grid size-6 place-items-center rounded-md border border-[var(--tone-green-border)] bg-[var(--tone-green-bg)] text-[var(--tone-green-fg)]">
                  <CircleCheck className="size-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight tabular-nums text-foreground">
                  {activeProjectsCount}
                </span>
                <span className="text-xs text-muted-foreground">
                  of {projects.length || 0} populated
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-border/80 bg-card p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>Rendering Engine</span>
                <span className="grid size-6 place-items-center rounded-md border border-[var(--tone-cyan-border)] bg-[var(--tone-cyan-bg)] text-[var(--tone-cyan-fg)]">
                  <Grid2x2 className="size-3.5" aria-hidden="true" />
                </span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight text-foreground">
                  60 FPS
                </span>
                <span className="text-xs text-muted-foreground">WASM / Canvas</span>
              </div>
            </div>
          </div>

          {/* Panelo View Tabs & Toolbar */}
          <div className="flex flex-col gap-3 border-b border-[var(--hairline)] pb-3.5 lg:flex-row lg:items-center lg:justify-between">
            {/* View Switcher (Overview | List | Table) */}
            <div
              role="tablist"
              aria-label="Project views"
              className="inline-flex w-fit items-center gap-1 rounded-lg border border-border/70 bg-muted/40 p-1"
            >
              {(
                [
                  { id: 'overview', label: 'Overview', icon: PanelsTopLeft },
                  { id: 'list', label: 'List', icon: List },
                  { id: 'table', label: 'Table', icon: TableIcon },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon
                const active = viewMode === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setViewMode(tab.id)}
                    className={cn(
                      'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                      active
                        ? 'bg-background text-foreground shadow-2xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Search + Filter + Sort Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <PaneloInput
                  ref={searchInputRef}
                  type="search"
                  aria-label="Search projects or equations"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search projects... (⌘K)"
                  className="h-8 rounded-lg pr-8 pl-8 text-xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchQuery('')}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Filter Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                  >
                    <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                    <span>
                      {filterTab === 'all'
                        ? 'Filter'
                        : filterTab === 'active'
                          ? 'Active'
                          : 'Empty'}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel className="text-xs">Status</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuRadioGroup
                    value={filterTab}
                    onValueChange={(v) => setFilterTab(v as FilterTab)}
                  >
                    <DropdownMenuRadioItem value="all">
                      All ({projects.length})
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="active">
                      With equations ({activeProjectsCount})
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="empty">
                      Empty ({projects.length - activeProjectsCount})
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Sort Dropdown */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 cursor-pointer gap-1.5 rounded-lg text-xs"
                  >
                    <ArrowUpDown className="size-3.5" aria-hidden="true" />
                    <span>
                      {sortBy === 'updated'
                        ? 'Last edited'
                        : sortBy === 'name'
                          ? 'Name'
                          : 'Equations'}
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuLabel className="text-xs">Sort by</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuRadioGroup
                    value={sortBy}
                    onValueChange={(v) => {
                      const nextKey = v as SortKey
                      setSortBy(nextKey)
                      setSortDir(nextKey === 'name' ? 'asc' : 'desc')
                    }}
                  >
                    <DropdownMenuRadioItem value="updated">Last edited</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="name">Name (A–Z)</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="equations">Most equations</DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Empty State */}
          {filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-card/40 px-6 py-16 text-center">
              <div className="grid size-11 place-items-center rounded-xl border border-border bg-muted/60 text-muted-foreground">
                <Folder className="size-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-foreground">
                {searchQuery || filterTab !== 'all' ? 'No matching projects' : 'No projects yet'}
              </h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                {searchQuery || filterTab !== 'all'
                  ? 'Try clearing your search query or switching the status filter.'
                  : 'Create a project to plot functions, inspect intersections, and persist your equations.'}
              </p>
              <div className="mt-5">
                {searchQuery || filterTab !== 'all' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearchQuery('')
                      setFilterTab('all')
                    }}
                  >
                    Reset filters
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
                    <CirclePlus className="size-4" aria-hidden="true" />
                    <span>Create First Project</span>
                  </Button>
                )}
              </div>
            </div>
          ) : viewMode === 'overview' ? (
            /* Panelo Overview Cards */
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredProjects.map((project) => (
                <div
                  key={project.id}
                  className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card p-4 shadow-2xs transition-[border-color,box-shadow] duration-150 hover:border-foreground/20 hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/dashboard/${project.id}`}
                        className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[var(--tone-blue-border)] bg-[var(--tone-blue-bg)] text-[var(--tone-blue-fg)]">
                          <Folder className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <h2 className="truncate text-[14.5px] font-semibold text-foreground group-hover:text-primary">
                            {project.name}
                          </h2>
                          <p className="text-[11.5px] text-muted-foreground">
                            {formatRelativeDate(project.updatedAt)}
                          </p>
                        </div>
                      </Link>

                      {renderActionsMenu(project)}
                    </div>

                    <Link
                      href={`/dashboard/${project.id}`}
                      className="mt-4 block space-y-1.5 rounded-lg"
                    >
                      {project.equations.length > 0 ? (
                        project.equations.map((eq) => (
                          <div
                            key={eq.id}
                            className="flex items-center gap-2 rounded-md border border-[var(--hairline)] bg-muted/35 px-2.5 py-1.5 font-mono text-xs text-foreground/80"
                          >
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: eq.color }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{eq.expression}</span>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-md border border-dashed border-[var(--hairline)] px-2.5 py-3 text-center text-xs text-muted-foreground">
                          Empty canvas — click to plot
                        </div>
                      )}
                    </Link>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--hairline)] pt-3 text-xs text-muted-foreground">
                    <span className="tabular-nums">
                      {project.equationCount}{' '}
                      {project.equationCount === 1 ? 'equation' : 'equations'}
                    </span>
                    <Link
                      href={`/dashboard/${project.id}`}
                      className="inline-flex items-center gap-1 font-medium text-foreground/80 transition-colors hover:text-foreground"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          ) : viewMode === 'list' ? (
            /* Panelo List View */
            <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-2xs">
              <ul className="divide-y divide-[var(--hairline)]" role="list">
                {filteredProjects.map((project) => (
                  <li
                    key={project.id}
                    className="group flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-foreground/[0.025]"
                  >
                    <Link
                      href={`/dashboard/${project.id}`}
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[var(--tone-blue-border)] bg-[var(--tone-blue-bg)] text-[var(--tone-blue-fg)]">
                        <Folder className="size-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-foreground group-hover:text-primary">
                            {project.name}
                          </span>
                          <span className="shrink-0 rounded-md border border-[var(--hairline)] bg-muted/50 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                            {project.equationCount} eq
                          </span>
                        </div>
                        {project.equations[0] && (
                          <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                            {project.equations[0].expression}
                          </p>
                        )}
                      </div>
                    </Link>

                    <div className="flex items-center gap-3">
                      <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:inline-flex">
                        <Clock className="size-3" aria-hidden="true" />
                        {formatRelativeDate(project.updatedAt)}
                      </span>
                      {renderActionsMenu(project)}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            /* Panelo Classic Table View with Sortable Columns */
            <div className="overflow-x-auto rounded-xl border border-border/80 bg-card shadow-2xs">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--hairline)] bg-muted/30 text-xs font-medium text-muted-foreground">
                    <th className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleTableSort('name')}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Project</span>
                        <ArrowUpDown className="size-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="hidden px-4 py-2.5 md:table-cell">Primary Expression</th>
                    <th className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleTableSort('equations')}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Equations</span>
                        <ArrowUpDown className="size-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleTableSort('updated')}
                        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
                      >
                        <span>Last Edited</span>
                        <ArrowUpDown className="size-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="w-12 px-4 py-2.5 text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--hairline)]">
                  {filteredProjects.map((project) => (
                    <tr
                      key={project.id}
                      className="transition-colors hover:bg-foreground/[0.025]"
                    >
                      <td className="px-4 py-3 font-medium">
                        <Link
                          href={`/dashboard/${project.id}`}
                          className="inline-flex items-center gap-2.5 text-foreground hover:text-primary"
                        >
                          <Folder className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <span className="truncate">{project.name}</span>
                        </Link>
                      </td>
                      <td className="hidden max-w-xs truncate px-4 py-3 font-mono text-xs text-muted-foreground md:table-cell">
                        {project.equations[0] ? (
                          <span className="inline-flex items-center gap-2">
                            <span
                              className="size-2 shrink-0 rounded-full"
                              style={{ backgroundColor: project.equations[0].color }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{project.equations[0].expression}</span>
                          </span>
                        ) : (
                          <span className="italic opacity-60">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-muted-foreground">
                        {project.equationCount}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {formatRelativeDate(project.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {renderActionsMenu(project)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Rename Project Dialog */}
      <Dialog
        open={Boolean(renameTarget)}
        onOpenChange={(open) => {
          if (!open) setRenameTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleRenameSubmit}>
            <DialogHeader>
              <DialogTitle>Rename Project</DialogTitle>
              <DialogDescription>
                Update the name for &ldquo;{renameTarget?.name}&rdquo;.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-5">
              <Label htmlFor="rename-project-input">Project name</Label>
              <PaneloInput
                id="rename-project-input"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                required
                autoFocus
              />
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setRenameTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isRenaming || !renameValue.trim()}
              >
                {isRenaming ? 'Saving...' : 'Save Name'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Project</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{deleteTarget?.name}&rdquo;? This will
              permanently remove all equations in this project.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-2 sm:gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={handleDeleteConfirm}
            >
              {isDeleting ? 'Deleting...' : 'Delete Project'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

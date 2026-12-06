'use client'

import React, { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { motion, useReducedMotion } from 'motion/react'
import {
  Clock,
  Folder,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
  ArrowUpRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { TextureButton } from '@/components/ui/texture-button'
import { NeumorphEyebrow } from '@/components/ui/neumorph-eyebrow'
import { RollingNumber } from '@/components/ui/rolling-number'
import {
  TextureCardStyled,
  TextureCardHeader,
  TextureCardContent,
  TextureCardFooter,
} from '@/components/ui/texture-card'
import { TextureOverlay } from '@/components/ui/texture-overlay'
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
import { cn } from '@/lib/utils'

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

export function ProjectsClient({ projects }: ProjectsClientProps) {
  const router = useRouter()
  const reduceMotion = useReducedMotion() ?? false

  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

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

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return projects
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.equations.some((eq) => eq.expression.toLowerCase().includes(q))
    )
  }, [projects, searchQuery])

  const totalEquations = useMemo(
    () => projects.reduce((sum, p) => sum + p.equationCount, 0),
    [projects]
  )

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

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* Header */}
      <header className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Projects
            </h1>
            <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs font-medium tabular-nums">
              <RollingNumber value={projects.length} />
              <span className="ml-1">{projects.length === 1 ? 'project' : 'projects'}</span>
            </Badge>
            <Badge variant="outline" className="rounded-full px-3 py-1 text-xs font-medium tabular-nums">
              <RollingNumber value={totalEquations} />
              <span className="ml-1">{totalEquations === 1 ? 'equation' : 'equations'}</span>
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground sm:text-base">
            Manage your mathematical simulations, equations, and interactive datasets.
          </p>
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <div className="w-fit">
              <TextureButton type="button" variant="primary">
                <Plus className="size-4" aria-hidden="true" />
                <span>New Project</span>
              </TextureButton>
            </div>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <form onSubmit={handleCreateSubmit}>
              <DialogHeader>
                <DialogTitle>Create New Project</DialogTitle>
                <DialogDescription>
                  Give your simulation project a descriptive name to get started.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 py-5">
                <Label htmlFor="project-name-input">Project name</Label>
                <Input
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
                <div className="w-fit">
                  <TextureButton
                    type="submit"
                    variant="primary"
                    disabled={isCreating || !newProjectName.trim()}
                  >
                    {isCreating ? 'Creating...' : 'Create Project'}
                  </TextureButton>
                </div>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </header>

      {/* Search & View Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search projects or equations"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search projects or equations..."
            className="h-10 rounded-xl bg-card pl-9 pr-9"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Clean Segmented View Toggle */}
        <div
          role="group"
          aria-label="Project layout view"
          className="inline-flex w-fit items-center rounded-xl border border-border bg-muted/70 p-1"
        >
          {(
            [
              { value: 'grid', label: 'Grid', icon: LayoutGrid },
              { value: 'list', label: 'List', icon: List },
            ] as const
          ).map((option) => {
            const Icon = option.icon
            const active = viewMode === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setViewMode(option.value)}
                className={cn(
                  'relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="dashboard-view-pill"
                    className="absolute inset-0 rounded-lg border border-border/70 bg-background shadow-xs"
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { type: 'spring', bounce: 0.15, duration: 0.3 }
                    }
                  />
                )}
                <Icon className="relative z-10 size-3.5" aria-hidden="true" />
                <span className="relative z-10">{option.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Empty State */}
      {filteredProjects.length === 0 ? (
        <TextureCardStyled className="relative overflow-hidden py-14 text-center">
          <TextureOverlay texture="dots" opacity={0.12} />
          <TextureCardContent className="relative z-10 flex flex-col items-center justify-center space-y-4">
            <div className="flex size-12 items-center justify-center rounded-2xl border border-border bg-muted text-muted-foreground">
              <Folder className="size-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-foreground">
                {searchQuery ? 'No matching projects' : 'No projects yet'}
              </h2>
              <p className="max-w-sm text-sm text-muted-foreground">
                {searchQuery
                  ? `No projects matched "${searchQuery}". Try a different keyword or clear your search.`
                  : 'Create your first simulation project to plot equations, analyze roots, and save your workspace.'}
              </p>
            </div>
            {searchQuery ? (
              <Button variant="outline" onClick={() => setSearchQuery('')}>
                Clear search
              </Button>
            ) : (
              <div className="w-fit">
                <TextureButton
                  type="button"
                  variant="primary"
                  onClick={() => setCreateOpen(true)}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  <span>Create First Project</span>
                </TextureButton>
              </div>
            )}
          </TextureCardContent>
        </TextureCardStyled>
      ) : viewMode === 'grid' ? (
        /* Grid View */
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project, index) => {
            const isRecent = index === 0 && !searchQuery
            return (
              <motion.div
                key={project.id}
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: reduceMotion ? 0 : 0.22,
                  delay: reduceMotion ? 0 : Math.min(index * 0.03, 0.18),
                }}
                className="group"
              >
                <TextureCardStyled
                  className={cn(
                    'flex h-full flex-col justify-between transition-all duration-200 group-hover:-translate-y-0.5 motion-reduce:group-hover:translate-y-0',
                    isRecent && 'border-primary/35 ring-1 ring-primary/15'
                  )}
                >
                  <TextureCardHeader className="px-6 pt-6 pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/dashboard/${project.id}`}
                        className="inline-flex size-10 items-center justify-center rounded-xl border border-border/80 bg-muted/70 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Open ${project.name}`}
                      >
                        <Folder className="size-5" aria-hidden="true" />
                      </Link>

                      <div className="flex items-center gap-1">
                        {isRecent && (
                          <NeumorphEyebrow
                            intent="primary"
                            className="mr-1 mb-0 gap-1 dark:border-primary/40 dark:bg-primary/15 dark:text-primary dark:shadow-none"
                          >
                            <Sparkles className="size-2.5" aria-hidden="true" />
                            <span>Recent</span>
                          </NeumorphEyebrow>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 text-muted-foreground hover:text-foreground"
                          aria-label={`Rename ${project.name}`}
                          onClick={() => {
                            setRenameTarget(project)
                            setRenameValue(project.name)
                          }}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 text-muted-foreground hover:text-destructive"
                          aria-label={`Delete ${project.name}`}
                          onClick={() => setDeleteTarget(project)}
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>

                    <Link
                      href={`/dashboard/${project.id}`}
                      className="mt-4 block space-y-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="truncate text-lg font-semibold text-foreground transition-colors group-hover:text-primary">
                          {project.name}
                        </h2>
                        <ArrowUpRight
                          className="size-4 shrink-0 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                          aria-hidden="true"
                        />
                      </div>

                      {/* Mini equation preview */}
                      <div className="min-h-14 space-y-1.5">
                        {project.equations.length > 0 ? (
                          project.equations.map((eq) => (
                            <div
                              key={eq.id}
                              className="flex items-center gap-2 rounded-lg border border-border/50 bg-muted/50 px-2.5 py-1 font-mono text-xs text-muted-foreground"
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
                          <p className="text-xs italic text-muted-foreground/80">
                            No equations plotted yet
                          </p>
                        )}
                      </div>
                    </Link>
                  </TextureCardHeader>

                  <TextureCardFooter className="border-t border-border/50 px-6 py-3.5">
                    <div className="flex w-full items-center justify-between text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="size-3.5" aria-hidden="true" />
                        <span>Edited {new Date(project.updatedAt).toLocaleDateString()}</span>
                      </span>
                      <span className="font-medium tabular-nums text-foreground/80">
                        {project.equationCount} {project.equationCount === 1 ? 'eq' : 'eqs'}
                      </span>
                    </div>
                  </TextureCardFooter>
                </TextureCardStyled>
              </motion.div>
            )
          })}
        </div>
      ) : (
        /* List View */
        <TextureCardStyled>
          <ul className="divide-y divide-border/60" role="list">
            {filteredProjects.map((project) => (
              <li
                key={project.id}
                className="group flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <Link
                  href={`/dashboard/${project.id}`}
                  className="flex min-w-0 flex-1 items-center gap-4 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-muted/70 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Folder className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate font-semibold text-foreground group-hover:text-primary">
                        {project.name}
                      </h2>
                      <span className="shrink-0 rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                        {project.equationCount} {project.equationCount === 1 ? 'eq' : 'eqs'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" aria-hidden="true" />
                        Edited {new Date(project.updatedAt).toLocaleDateString()}
                      </span>
                      {project.equations[0] && (
                        <span className="hidden truncate font-mono sm:inline">
                          • {project.equations[0].expression}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>

                <div className="flex items-center justify-end gap-1">
                  <Button asChild variant="ghost" size="sm" className="gap-1.5">
                    <Link href={`/dashboard/${project.id}`}>
                      <span>Open</span>
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-foreground"
                    aria-label={`Rename ${project.name}`}
                    onClick={() => {
                      setRenameTarget(project)
                      setRenameValue(project.name)
                    }}
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-muted-foreground hover:text-destructive"
                    aria-label={`Delete ${project.name}`}
                    onClick={() => setDeleteTarget(project)}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </TextureCardStyled>
      )}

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
              <Input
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
              <div className="w-fit">
                <TextureButton
                  type="submit"
                  variant="primary"
                  disabled={isRenaming || !renameValue.trim()}
                >
                  {isRenaming ? 'Saving...' : 'Save Name'}
                </TextureButton>
              </div>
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

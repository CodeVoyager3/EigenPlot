'use client'

import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Copy,
  Ellipsis,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import {
  createProjectFromGraph,
  deleteProject,
  duplicateProject,
  renameProject,
} from '@/app/dashboard/actions'
import { GraphThumbnail } from '@/components/graph/graph-thumbnail'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/panelo-ui/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { pendingSaves } from '@/hooks/use-autosave'
import type { Viewport } from '@/hooks/use-graph'
import { STARTERS, starterEquations, type Starter } from '@/lib/starters'
import { cn } from '@/lib/utils'

export interface DashboardProject {
  id: string
  name: string
  updatedAt: string
  equationCount: number
  equations: { expression: string; color: string }[]
  viewport: Viewport
  params: Record<string, number>
}

type SortKey = 'recent' | 'name'
type Layout = 'grid' | 'list'

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] focus-visible:ring-offset-1'
const starterData = STARTERS.map((s) => ({ ...s, drawn: starterEquations(s) }))

function editedAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'Edited just now'
  if (minutes < 60) return `Edited ${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Edited ${hours} h ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Edited yesterday'
  if (days < 7) return `Edited ${days} days ago`
  const date = new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  })
  return `Edited ${date}`
}

export function ProjectsClient({
  projects,
  errorCode,
  menu,
}: {
  /** null when they could not be loaded. */
  projects: DashboardProject[] | null
  errorCode?: string
  menu: ReactNode
}) {
  const router = useRouter()
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SortKey>('recent')
  const [layout, setLayout] = useState<Layout>('grid')
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<DashboardProject | null>(null)
  const [deleting, setDeleting] = useState<DashboardProject | null>(null)
  const [busy, startTransition] = useTransition()

  // Coming straight from a graph: its last edit may still have been on the way to the server
  useEffect(() => {
    let active = true
    void pendingSaves()?.then(() => active && router.refresh())
    return () => {
      active = false
    }
  }, [router])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement
      if (((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault()
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const search = useDeferredValue(query.trim().toLowerCase())
  const shown = useMemo(() => {
    const list = (projects ?? []).filter(
      (p) =>
        p.name.toLowerCase().includes(search) ||
        p.equations.some((e) => e.expression.toLowerCase().includes(search))
    )
    return sort === 'name' ? list.sort((a, b) => a.name.localeCompare(b.name)) : list
  }, [projects, search, sort])

  const create = (starter?: Starter) => {
    if (creating) return
    setError(null)
    setCreating(starter?.name ?? 'blank')
    createProjectFromGraph({
      name: starter?.name,
      equations: starter ? starterEquations(starter) : [],
      viewport: starter?.viewport,
      params: starter?.params,
    })
      .catch(() => ({ error: 'Could not reach the server. Check your connection and try again.' }))
      .then((result) => {
        if ('id' in result) {
          router.push(`/dashboard/${result.id}`)
        } else {
          setError(result.error)
          setCreating(null)
        }
      })
  }

  const run = (action: () => Promise<{ error?: string } | { id: string }>, done?: () => void) =>
    startTransition(async () => {
      setError(null)
      const result = await action().catch(() => ({
        error: 'Could not reach the server. Check your connection and try again.',
      }))
      if ('error' in result && result.error) setError(result.error)
      else done?.()
    })

  const isEmpty = projects?.length === 0

  const actions = (project: DashboardProject) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Options for ${project.name}`}
        className={cn(
          'grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-[#374151] hover:bg-[#eef1f6]',
          focusRing
        )}
      >
        <Ellipsis className="size-5" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem className="min-h-11" onClick={() => setRenaming(project)}>
          <Pencil aria-hidden="true" /> Rename
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-11" onClick={() => run(() => duplicateProject(project.id))}>
          <Copy aria-hidden="true" /> Duplicate
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          className="min-h-11"
          onClick={() => setDeleting(project)}
        >
          <Trash2 aria-hidden="true" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const count = (p: DashboardProject) =>
    p.equationCount === 0
      ? 'Empty'
      : `${p.equationCount} ${p.equationCount === 1 ? 'expression' : 'expressions'}`

  return (
    <main className="min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
        <header className="flex h-16 items-center gap-2 lg:mt-4">
          <div className="-ml-2 lg:hidden">{menu}</div>
          <h1 className="flex-1 text-xl font-semibold tracking-tight lg:text-2xl">My graphs</h1>
          <button
            type="button"
            onClick={() => create()}
            disabled={creating !== null}
            className={cn(
              'inline-flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-[#0a0a0a] px-4 text-sm font-medium text-white hover:bg-[#3b588c] disabled:cursor-default',
              focusRing
            )}
          >
            {creating === 'blank' ? (
              <Loader2 className="size-[18px] animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Plus className="size-[18px]" aria-hidden="true" />
            )}
            New graph
          </button>
        </header>

        {error && (
          <p role="alert" className="mt-2 flex items-center gap-2 rounded-lg border border-[#f0c4bf] bg-[#fdf3f2] px-4 py-3 text-sm text-[#8f1d14]">
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}

        {projects === null ? (
          <div role="alert" className="mt-10 rounded-xl border border-[#d5dbe6] px-6 py-12 text-center">
            <h2 className="text-lg font-semibold">Your graphs could not be loaded</h2>
            <p className="mx-auto mt-1 max-w-md text-[15px] text-[#4b5563]">
              The database did not respond as expected. Nothing has been deleted. (Error {errorCode})
            </p>
            <Button className="mt-5 h-11 px-5" onClick={() => router.refresh()}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            {!isEmpty && (
              <>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="relative min-w-48 flex-1 sm:max-w-sm">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-[#5b6577]"
                      aria-hidden="true"
                    />
                    <input
                      ref={searchRef}
                      type="text"
                      role="searchbox"
                      aria-label="Search graphs by name or equation"
                      placeholder="Search by name or equation"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                      className="h-11 w-full rounded-lg border border-[#c3cad8] bg-white pr-10 pl-10 text-base outline-none placeholder:text-[#5b6577] focus:border-[#3b588c] focus:ring-2 focus:ring-[#3b588c]/30 lg:text-sm"
                    />
                    {query && (
                      <button
                        type="button"
                        aria-label="Clear search"
                        onClick={() => {
                          setQuery('')
                          searchRef.current?.focus()
                        }}
                        className={cn('absolute top-1 right-1 grid size-9 cursor-pointer place-items-center rounded-md hover:bg-[#eef1f6]', focusRing)}
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                  <label className="sr-only" htmlFor="sort-graphs">Sort by</label>
                  <select
                    id="sort-graphs"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortKey)}
                    className="h-11 cursor-pointer rounded-lg border border-[#c3cad8] bg-white px-3 text-sm font-medium outline-none focus:border-[#3b588c] focus:ring-2 focus:ring-[#3b588c]/30"
                  >
                    <option value="recent">Last edited</option>
                    <option value="name">Name</option>
                  </select>
                  <button
                    type="button"
                    aria-label={layout === 'grid' ? 'Show as list' : 'Show as grid'}
                    onClick={() => setLayout(layout === 'grid' ? 'list' : 'grid')}
                    className={cn(
                      'grid size-11 cursor-pointer place-items-center rounded-lg border border-[#c3cad8] hover:bg-[#f1f4f9]',
                      focusRing
                    )}
                  >
                    {layout === 'grid' ? (
                      <List className="size-[18px]" aria-hidden="true" />
                    ) : (
                      <LayoutGrid className="size-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <p role="status" className="sr-only">
                  {search ? `${shown.length} graphs found` : ''}
                </p>
                {shown.length === 0 ? (
                  <div className="py-16 text-center">
                    <p className="text-[15px] text-[#374151]">Nothing matches “{query}”.</p>
                    <Button variant="outline" className="mt-4 h-11" onClick={() => setQuery('')}>
                      Clear search
                    </Button>
                  </div>
                ) : (
                  <ul
                    className={cn(
                      'mt-5',
                      layout === 'grid'
                        ? 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] gap-4'
                        : 'divide-y divide-[#e5e8ef] overflow-hidden rounded-xl border border-[#d5dbe6]'
                    )}
                  >
                    {shown.map((project) => (
                      <li
                        key={project.id}
                        className={cn(
                          'group relative bg-white has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-[#3b588c]',
                          layout === 'grid'
                            ? 'overflow-hidden rounded-xl border border-[#d5dbe6] transition-colors hover:border-[#3b588c]'
                            : 'flex items-center gap-3 p-2 hover:bg-[#f7f9fc]'
                        )}
                      >
                        <GraphThumbnail
                          equations={project.equations}
                          viewport={project.viewport}
                          params={project.params}
                          className={
                            layout === 'grid'
                              ? 'aspect-[16/10] w-full border-b border-[#e5e8ef]'
                              : 'h-14 w-20 shrink-0 rounded-md border border-[#e5e8ef]'
                          }
                        />
                        <div className={cn('flex min-w-0 flex-1 items-center gap-1', layout === 'grid' && 'py-2 pr-1.5 pl-4')}>
                          <div className="min-w-0 flex-1">
                            <h2 className="truncate text-[15px] font-semibold group-hover:text-[#3b588c]">
                              {/* The whole card opens the graph; the options button sits above it */}
                              <Link href={`/dashboard/${project.id}`} className="outline-none after:absolute after:inset-0">
                                {project.name}
                              </Link>
                            </h2>
                            <p className="truncate text-[13px] text-[#4b5563]" suppressHydrationWarning>
                              {editedAgo(project.updatedAt)} · {count(project)}
                            </p>
                          </div>
                          <div className="relative z-10">{actions(project)}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {!search && (
              <section aria-labelledby="starters" className={isEmpty ? 'mt-8' : 'mt-12'}>
                <h2 id="starters" className={cn('font-semibold', isEmpty ? 'text-lg' : 'text-[15px]')}>
                  {isEmpty ? 'Make your first graph' : 'Start from an example'}
                </h2>
                {isEmpty && (
                  <p className="mt-1 max-w-xl text-[15px] text-[#4b5563]">
                    Pick an example to change, or start blank. Everything saves by itself.
                  </p>
                )}
                <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {starterData.map((starter) => (
                    <li key={starter.name}>
                      <button
                        type="button"
                        onClick={() => create(starter)}
                        disabled={creating !== null}
                        aria-busy={creating === starter.name}
                        className={cn(
                          'w-full cursor-pointer overflow-hidden rounded-xl border border-[#d5dbe6] bg-white text-left transition-colors hover:border-[#3b588c] disabled:cursor-default aria-busy:opacity-60',
                          focusRing
                        )}
                      >
                        <GraphThumbnail
                          equations={starter.drawn}
                          viewport={starter.viewport}
                          params={starter.params}
                          className="aspect-[3/2] w-full border-b border-[#e5e8ef]"
                        />
                        <span className="block px-3 pt-2 text-sm leading-tight font-medium">{starter.name}</span>
                        <span className="block px-3 pt-0.5 pb-2.5 text-[13px] text-[#4b5563]">
                          {creating === starter.name ? 'Opening…' : starter.hint}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      <Dialog open={renaming !== null} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const name = String(new FormData(e.currentTarget).get('name') ?? '')
              if (renaming) run(() => renameProject(renaming.id, name), () => setRenaming(null))
            }}
          >
            <DialogHeader>
              <DialogTitle>Rename graph</DialogTitle>
              <DialogDescription className="sr-only">Choose a new name</DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-5">
              <Label htmlFor="rename-graph">Name</Label>
              <Input
                id="rename-graph"
                name="name"
                key={renaming?.id}
                defaultValue={renaming?.name}
                maxLength={120}
                required
                autoFocus
                onFocus={(e) => e.target.select()}
                className="h-11 text-base"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" className="h-11" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
              <Button type="submit" className="h-11" disabled={busy}>
                {busy ? 'Saving…' : 'Save name'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete “{deleting?.name}”?</DialogTitle>
            <DialogDescription>
              {deleting?.equationCount
                ? `Its ${count(deleting)} will be deleted too. This cannot be undone.`
                : 'This cannot be undone.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            {/* First in the dialog, so it gets focus and Enter does no harm */}
            <Button type="button" variant="outline" className="h-11" onClick={() => setDeleting(null)}>
              Keep it
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-11"
              disabled={busy}
              onClick={() => deleting && run(() => deleteProject(deleting.id), () => setDeleting(null))}
            >
              {busy ? 'Deleting…' : 'Delete graph'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}

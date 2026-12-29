'use server'

import { randomUUID } from 'node:crypto'
import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { db } from '@/lib/db'
import { logDatabaseError } from '@/lib/db-errors'
import { parseChanges } from '@/lib/project-state'

export interface RecentProjectItem {
  id: string
  name: string
  primaryColor: string | null
}

type ActionResult = { error?: string }
type CreateResult = { id: string } | { error: string }

const SIGNED_OUT = 'You are signed out. Sign in and try again.'
const failed = (where: string, err: unknown) => ({
  error: `The database did not respond as expected, so nothing was changed. (Error ${logDatabaseError(where, err)})`,
})
const DEFAULT_NAME = 'Untitled graph'

const cleanName = (name: unknown) =>
  typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, 120) : ''

export async function getRecentProjects(limit = 5): Promise<RecentProjectItem[]> {
  const { userId } = await auth()
  if (!userId) return []
  try {
    const projects = await db.project.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: Math.min(20, Math.max(1, Math.floor(limit) || 5)),
      select: {
        id: true,
        name: true,
        equations: { take: 1, orderBy: { createdAt: 'asc' }, select: { color: true } },
      },
    })
    return projects.map((p) => ({
      id: p.id,
      name: p.name,
      primaryColor: p.equations[0]?.color ?? null,
    }))
  } catch (err) {
    logDatabaseError('getRecentProjects', err)
    return []
  }
}

/** Creates a project, optionally filled from the calculator or a starter graph. */
export async function createProjectFromGraph(input: {
  name?: string
  equations: { expression: string; color: string; visible: boolean }[]
  viewport?: unknown
  params?: unknown
}): Promise<CreateResult> {
  const { userId } = await auth()
  if (!userId) return { error: SIGNED_OUT }

  const now = Date.now()
  const changes = Array.isArray(input?.equations)
    ? parseChanges({
        // Fresh ids: the browser's copy keeps its own, and may be saved more than once
        upserts: input.equations
          .filter((e) => typeof e?.expression === 'string' && e.expression.trim())
          .map((e, i) => ({
            id: randomUUID(),
            expression: e.expression,
            color: e.color,
            visible: e.visible,
            createdAt: now + i,
          })),
        deletes: [],
        viewport: input.viewport,
        params: input.params,
      })
    : null
  if (!changes) return { error: 'This graph contains something that cannot be saved.' }

  try {
    const project = await db.project.create({
      data: {
        name: cleanName(input.name) || DEFAULT_NAME,
        userId,
        data: {
          ...(changes.viewport ? { viewport: { ...changes.viewport } } : {}),
          params: changes.params ?? {},
        },
        equations: {
          create: changes.upserts.map((e) => ({ ...e, createdAt: new Date(e.createdAt) })),
        },
      },
      select: { id: true },
    })
    revalidatePath('/dashboard')
    return { id: project.id }
  } catch (err) {
    return failed('createProjectFromGraph', err)
  }
}

export async function duplicateProject(projectId: string): Promise<CreateResult> {
  const { userId } = await auth()
  if (!userId) return { error: SIGNED_OUT }
  try {
    const source = await db.project.findFirst({
      where: { id: String(projectId), userId },
      include: { equations: { orderBy: { createdAt: 'asc' } } },
    })
    if (!source) return { error: 'That graph no longer exists.' }
    const copy = await db.project.create({
      data: {
        name: `${source.name} (copy)`.slice(0, 120),
        userId,
        data: source.data ?? {},
        equations: {
          create: source.equations.map(({ expression, color, visible, createdAt }) => ({
            expression,
            color,
            visible,
            createdAt,
          })),
        },
      },
      select: { id: true },
    })
    revalidatePath('/dashboard')
    return copy
  } catch (err) {
    return failed('duplicateProject', err)
  }
}

export async function renameProject(projectId: string, name: string): Promise<ActionResult> {
  const { userId } = await auth()
  if (!userId) return { error: SIGNED_OUT }
  const next = cleanName(name)
  if (!next) return { error: 'Give the graph a name.' }
  try {
    const { count } = await db.project.updateMany({
      where: { id: String(projectId), userId },
      data: { name: next },
    })
    if (count === 0) return { error: 'That graph no longer exists.' }
    revalidatePath('/dashboard')
    return {}
  } catch (err) {
    return failed('renameProject', err)
  }
}

export async function deleteProject(projectId: string): Promise<ActionResult> {
  const { userId } = await auth()
  if (!userId) return { error: SIGNED_OUT }
  try {
    await db.project.deleteMany({ where: { id: String(projectId), userId } })
    revalidatePath('/dashboard')
    return {}
  } catch (err) {
    return failed('deleteProject', err)
  }
}

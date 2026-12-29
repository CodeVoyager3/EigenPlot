import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import type { Prisma } from '@prisma/client'
import { db } from '@/lib/db'
import { logDatabaseError } from '@/lib/db-errors'
import { MAX_EQUATIONS, parseChanges } from '@/lib/project-state'

class SaveRefused extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

/**
 * Autosave endpoint: applies one batch of changes to a project the caller owns.
 * A route handler rather than a server action so the browser can still deliver it
 * while the tab is closing (fetch keepalive), and so a save never re-renders the page.
 */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Signed out' }, { status: 401 })
  }

  const { projectId } = await params
  const changes = parseChanges(await request.json().catch(() => null))
  if (!changes) {
    return NextResponse.json({ error: 'Invalid changes' }, { status: 400 })
  }

  try {
    const updatedAt = await db.$transaction(async (tx) => {
      const project = await tx.project.findFirst({
        where: { id: projectId, userId },
        select: { data: true },
      })
      if (!project) throw new SaveRefused(404, 'Project not found')

      if (changes.deletes.length > 0) {
        await tx.equation.deleteMany({ where: { projectId, id: { in: changes.deletes } } })
      }

      // Ids come from the browser, so an id that already exists must be in this project
      const existing = await tx.equation.findMany({
        where: { id: { in: changes.upserts.map((e) => e.id) } },
        select: { id: true, projectId: true },
      })
      if (existing.some((e) => e.projectId !== projectId)) {
        throw new SaveRefused(409, 'Equation belongs to another project')
      }
      if (changes.upserts.length > existing.length) {
        const count = await tx.equation.count({ where: { projectId } })
        if (count + changes.upserts.length - existing.length > MAX_EQUATIONS) {
          throw new SaveRefused(413, `A project can hold ${MAX_EQUATIONS} equations`)
        }
      }
      // Upsert, so a save repeated by a closing tab cannot collide with the first one
      for (const { id, createdAt, ...fields } of changes.upserts) {
        await tx.equation.upsert({
          where: { id },
          update: fields,
          create: { id, projectId, createdAt: new Date(createdAt), ...fields },
        })
      }

      const previous =
        project.data && typeof project.data === 'object' && !Array.isArray(project.data)
          ? (project.data as Prisma.JsonObject)
          : {}
      const saved = await tx.project.update({
        where: { id: projectId },
        data: {
          updatedAt: new Date(), // equation edits count as project edits
          data: {
            ...previous,
            ...(changes.viewport ? { viewport: { ...changes.viewport } } : {}),
            ...(changes.params ? { params: changes.params } : {}),
          },
        },
        select: { updatedAt: true },
      })
      return saved.updatedAt
    })
    return NextResponse.json({ updatedAt: updatedAt.getTime() })
  } catch (err) {
    if (err instanceof SaveRefused) {
      return NextResponse.json({ error: err.message }, { status: err.status })
    }
    const code = logDatabaseError('autosave', err)
    return NextResponse.json({ error: `Could not save (Error ${code})` }, { status: 500 })
  }
}

'use server'

import { db } from '@/lib/db'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'

export interface RecentProjectItem {
  id: string
  name: string
  primaryColor: string | null
  equationCount: number
}

export async function getRecentProjects(limit = 5): Promise<RecentProjectItem[]> {
  try {
    const { userId } = await auth()
    if (!userId) return []

    const projects = await db.project.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        name: true,
        _count: {
          select: { equations: true },
        },
        equations: {
          take: 1,
          orderBy: { createdAt: 'asc' },
          select: { color: true },
        },
      },
    })

    return projects.map((p) => ({
      id: p.id,
      name: p.name,
      primaryColor: p.equations[0]?.color ?? null,
      equationCount: p._count.equations,
    }))
  } catch (err) {
    console.error('[getRecentProjects] Failed to load recent projects:', err)
    return []
  }
}

export async function createProject(formData: FormData) {
  const rawName = formData.get('name') as string
  const name = rawName?.trim()

  const { userId } = await auth()

  if (!userId) {
    redirect('/login')
  }

  if (!name) {
    redirect('/dashboard')
  }

  try {
    const project = await db.project.create({
      data: {
        name,
        userId,
      },
    })

    revalidatePath('/dashboard')
    redirect(`/dashboard/${project.id}`)
  } catch (e: unknown) {
    const err = e as { message?: string; digest?: string }
    if (err?.message === 'NEXT_REDIRECT' || err?.digest?.startsWith('NEXT_REDIRECT')) {
      throw e
    }
    console.error('Failed to create project:', e)
    redirect('/dashboard')
  }
}

export async function renameProject(projectId: string, name: string) {
  const { userId } = await auth()
  if (!userId) {
    throw new Error('Unauthorized')
  }

  const trimmed = name.trim()
  if (!trimmed) {
    throw new Error('Project name cannot be empty')
  }

  await db.project.updateMany({
    where: {
      id: projectId,
      userId,
    },
    data: {
      name: trimmed,
    },
  })

  revalidatePath('/dashboard')
}

export async function deleteProject(projectId: string) {
  const { userId } = await auth()
  if (!userId) {
    throw new Error('Unauthorized')
  }

  await db.project.deleteMany({
    where: {
      id: projectId,
      userId,
    },
  })

  revalidatePath('/dashboard')
}

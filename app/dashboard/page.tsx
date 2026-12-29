import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { MobileNav, Sidebar } from '@/components/dashboard/sidebar'
import { ProjectsClient, type DashboardProject } from '@/components/dashboard/projects-client'
import { db } from '@/lib/db'
import { logDatabaseError } from '@/lib/db-errors'
import { parseParams, parseViewport } from '@/lib/project-state'

export const metadata: Metadata = { title: 'My graphs' }

async function loadProjects(userId: string): Promise<DashboardProject[] | { errorCode: string }> {
  try {
    const projects = await db.project.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { equations: true } },
        // Enough to draw a recognisable thumbnail
        equations: {
          where: { visible: true },
          take: 8,
          orderBy: { createdAt: 'asc' },
          select: { expression: true, color: true },
        },
      },
    })
    return projects.map((p) => {
      const data = (p.data ?? {}) as { viewport?: unknown; params?: unknown }
      return {
        id: p.id,
        name: p.name,
        updatedAt: p.updatedAt.toISOString(),
        equationCount: p._count.equations,
        equations: p.equations,
        viewport: parseViewport(data.viewport) ?? { xMin: -10, xMax: 10, yMin: -10, yMax: 10 },
        params: parseParams(data.params),
      }
    })
  } catch (err) {
    // Shown as an error, never as "no graphs yet"
    return { errorCode: logDatabaseError('dashboard', err) }
  }
}

export default async function DashboardPage() {
  const { userId } = await auth()
  if (!userId) {
    redirect('/login')
  }

  const loaded = await loadProjects(userId)

  return (
    <div className="flex h-dvh overflow-hidden bg-white text-[#0a0a0a]">
      <Sidebar />
      <ProjectsClient
        projects={Array.isArray(loaded) ? loaded : null}
        errorCode={Array.isArray(loaded) ? undefined : loaded.errorCode}
        menu={<MobileNav />}
      />
    </div>
  )
}

import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { db } from '@/lib/db'
import { DashboardShell } from '@/components/dashboard/dashboard-shell'
import { Sidebar } from '@/components/dashboard/sidebar'
import {
  ProjectsClient,
  type DashboardProjectItem,
} from '@/components/dashboard/projects-client'

export default async function DashboardPage() {
  const { userId } = await auth()

  if (!userId) {
    redirect('/login')
  }

  let serializedProjects: DashboardProjectItem[] = []

  try {
    const projects = await db.project.findMany({
      where: {
        userId,
      },
      orderBy: {
        updatedAt: 'desc',
      },
      include: {
        _count: {
          select: { equations: true },
        },
        equations: {
          take: 3,
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            expression: true,
            color: true,
          },
        },
      },
    })

    serializedProjects = projects.map((p) => ({
      id: p.id,
      name: p.name,
      updatedAt: p.updatedAt.toISOString(),
      equationCount: p._count.equations,
      equations: p.equations,
    }))
  } catch (err) {
    console.error('[DashboardPage] Failed to load projects:', err)
  }

  return (
    <DashboardShell>
      <Sidebar />
      <main className="min-w-0 flex-1 overflow-hidden bg-white">
        <ProjectsClient projects={serializedProjects} />
      </main>
    </DashboardShell>
  )
}

import { db } from "@/lib/db";
import { Studio } from "@/components/studio/studio";
import { redirect } from "next/navigation";
import { GraphProvider } from "@/hooks/use-graph";
import { parseParams, parseViewport } from "@/lib/project-state";
import { auth } from "@clerk/nextjs/server";

export async function generateMetadata({ params }: { params: Promise<{ projectId: string }> }) {
    const { projectId } = await params;
    const { userId } = await auth();
    const project = userId
        ? await db.project.findFirst({ where: { id: projectId, userId }, select: { name: true } })
        : null;
    return { title: project?.name ?? "Project" };
}

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
    const { projectId } = await params;
    const { userId } = await auth();

    if (!userId) {
        redirect("/login");
    }

    const project = await db.project.findUnique({
        where: {
            id: projectId,
            userId: userId
        },
        include: {
            equations: {
                orderBy: {
                    createdAt: 'asc'
                }
            }
        }
    });

    if (!project) {
        redirect("/dashboard");
    }

    const data = (project.data ?? {}) as { viewport?: unknown; params?: unknown };

    return (
        <GraphProvider
            key={project.id}
            initialEquations={project.equations.map((e) => ({
                id: e.id,
                expression: e.expression,
                color: e.color,
                visible: e.visible,
                createdAt: e.createdAt.getTime(),
            }))}
            initialViewport={parseViewport(data.viewport)}
            initialParams={parseParams(data.params)}
            projectId={project.id}
            projectName={project.name}
            updatedAt={project.updatedAt.getTime()}
        >
            <Studio />
        </GraphProvider>
    );
}

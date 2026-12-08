import { db } from "@/lib/db";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { WorkspaceSidebar } from "@/components/dashboard/workspace-sidebar";
import { ControlPanel } from "@/components/dashboard/control-panel";
import { VisualizationPane } from "@/components/dashboard/visualization-pane";
import { redirect } from "next/navigation";
import { GraphProvider, type Viewport } from "@/hooks/use-graph";
import { auth } from "@clerk/nextjs/server";

function parseInitialViewport(data: unknown): Viewport | undefined {
    if (!data || typeof data !== "object") return undefined;
    const vp = (data as { viewport?: unknown }).viewport;
    if (!vp || typeof vp !== "object") return undefined;
    const candidate = vp as Partial<Viewport>;
    if (
        typeof candidate.xMin === "number" &&
        typeof candidate.xMax === "number" &&
        typeof candidate.yMin === "number" &&
        typeof candidate.yMax === "number" &&
        Number.isFinite(candidate.xMin) &&
        Number.isFinite(candidate.xMax) &&
        Number.isFinite(candidate.yMin) &&
        Number.isFinite(candidate.yMax)
    ) {
        return {
            xMin: candidate.xMin,
            xMax: candidate.xMax,
            yMin: candidate.yMin,
            yMax: candidate.yMax,
        };
    }
    return undefined;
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

    const initialViewport = parseInitialViewport(project.data);

    return (
        <DashboardShell>
            <GraphProvider
                initialEquations={project.equations}
                initialViewport={initialViewport}
                projectId={project.id}
            >
                <WorkspaceSidebar />
                <ControlPanel />
                <VisualizationPane />
            </GraphProvider>
        </DashboardShell>
    );
}

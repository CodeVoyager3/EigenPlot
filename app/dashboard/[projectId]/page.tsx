import { db } from "@/lib/db";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { Sidebar } from "@/components/dashboard/sidebar";
import { ControlPanel } from "@/components/dashboard/control-panel";
import { VisualizationPane } from "@/components/dashboard/visualization-pane";
import { redirect } from "next/navigation";
import { GraphProvider } from "@/hooks/use-graph";
import { auth } from "@clerk/nextjs/server";

export default async function ProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
    const { projectId } = await params;
    const { userId } = await auth();

    if (!userId) {
        redirect("/login");
    }

    // Fetch Project AND Equations in one query
    const project = await db.project.findUnique({
        where: {
            id: projectId,
            userId: userId
        },
        include: {
            equations: {
                orderBy: {
                    createdAt: 'asc' // Keep equations in order of creation
                }
            }
        }
    });

    if (!project) {
        redirect("/dashboard");
    }

    return (
        <DashboardShell>
            {/* Initialize the Provider with real database data */}
            <GraphProvider
                initialEquations={project.equations}
                projectId={project.id}
            >
                <Sidebar />
                <ControlPanel />
                <VisualizationPane />
            </GraphProvider>
        </DashboardShell>
    );
}
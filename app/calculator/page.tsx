import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { WorkspaceSidebar } from "@/components/dashboard/workspace-sidebar";
import { ControlPanel } from "@/components/dashboard/control-panel";
import { VisualizationPane } from "@/components/dashboard/visualization-pane";
import { GraphProvider } from "@/hooks/use-graph";

export default function CalculatorPage() {
    return (
        <DashboardShell>
            <GraphProvider>
                <WorkspaceSidebar />
                <ControlPanel />
                <VisualizationPane />
            </GraphProvider>
        </DashboardShell>
    );
}

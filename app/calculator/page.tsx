import type { Metadata } from 'next';
import { Studio } from '@/components/studio/studio';
import { GraphProvider } from '@/hooks/use-graph';

export const metadata: Metadata = {
    title: 'Graphing calculator',
    description:
        'Plot functions, circles and other relations, polar curves and vector fields. Free, no account needed.',
};

export default function CalculatorPage() {
    return (
        <GraphProvider>
            <Studio />
        </GraphProvider>
    );
}

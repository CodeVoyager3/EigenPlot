'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Viewport } from '@/hooks/use-graph';
import { graphEngine } from '@/lib/graph-engine';
import { drawGrid, fitAspect, strokeSegments } from '@/lib/graph-renderer';
import { cn } from '@/lib/utils';

/** A small, static drawing of a graph. Decorative: the text next to it names the content. */
export function GraphThumbnail({
    equations,
    viewport,
    params,
    labels = false,
    className,
}: {
    equations: { expression: string; color: string }[];
    viewport: Viewport;
    params?: Record<string, number>;
    /** Numbered axes, for graphs large enough to read them. */
    labels?: boolean;
    className?: string;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [seen, setSeen] = useState(false);
    const version = useSyncExternalStore(graphEngine.subscribe, graphEngine.getVersion, () => 0);

    // Long lists draw only what has been scrolled into view
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) return;
                setSeen(true);
                observer.disconnect();
            },
            { rootMargin: '200px' }
        );
        observer.observe(canvas);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!seen || !canvas || !ctx) return;
        let drawnWidth = 0;
        let drawnHeight = 0;
        const draw = () => {
            const dpr = Math.min(2, window.devicePixelRatio || 1);
            const width = Math.round(canvas.clientWidth * dpr);
            const height = Math.round(canvas.clientHeight * dpr);
            if (width === 0 || height === 0) return;
            if (width === drawnWidth && height === drawnHeight) return;
            drawnWidth = width;
            drawnHeight = height;
            // Assigning a size reallocates the canvas, even when it has not changed
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            const vp = fitAspect(viewport, width, height);
            drawGrid(ctx, width, height, vp, { dpr, labels });
            graphEngine.setParams(params ?? {});
            for (const { expression, color } of equations) {
                const kind = graphEngine.kind(expression);
                const isField = kind === 'vector' || kind === 'slope';
                const scale = isField ? dpr : 1;
                const segments = graphEngine.sample(expression, {
                    ...vp,
                    widthPx: width / scale,
                    heightPx: height / scale,
                });
                if (segments) strokeSegments(ctx, segments, color, (isField ? (labels ? 1.4 : 1) : labels ? 2.6 : 2) * dpr, scale);
            }
        };
        draw();
        const observer = new ResizeObserver(draw);
        observer.observe(canvas);
        return () => observer.disconnect();
    }, [seen, version, equations, viewport, params, labels]);

    return <canvas ref={canvasRef} aria-hidden="true" className={cn('block', className)} />;
}

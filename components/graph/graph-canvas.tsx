'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { useGraph, type Viewport } from '@/hooks/use-graph';
import {
    eigenPlotWasm,
    FeaturePointType,
    type GraphFeaturePoint,
} from '@/lib/wasm-engine';
import * as math from 'mathjs';

const FEATURE_LABELS: Record<FeaturePointType, string> = {
    [FeaturePointType.ROOT]: 'Root',
    [FeaturePointType.EXTREMUM]: 'Extremum',
    [FeaturePointType.Y_INTERCEPT]: 'Y-Intercept',
    [FeaturePointType.INTERSECTION]: 'Intersection',
};

export function GraphCanvas({ theme }: { theme?: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const { equations, viewport, setViewport } = useGraph();

    // Mutable viewport ref prevents full React Context re-renders during 120fps mouse pan/wheel
    const activeViewportRef = useRef<Viewport>(viewport);
    const rafIdRef = useRef<number | null>(null);
    const featurePointsRef = useRef<GraphFeaturePoint[]>([]);
    const [wasmReady, setWasmReady] = useState(false);
    const [hoveredFeature, setHoveredFeature] = useState<GraphFeaturePoint | null>(null);

    useEffect(() => {
        let mounted = true;
        eigenPlotWasm.init().then((ready) => {
            if (mounted) setWasmReady(ready);
        });
        return () => {
            mounted = false;
        };
    }, []);

    // Keep ref synchronized when external buttons (+, -, Home) update React state
    useEffect(() => {
        activeViewportRef.current = viewport;
    }, [viewport]);

    const toPx = (x: number, y: number, width: number, height: number, vp: Viewport) => {
        const px = ((x - vp.xMin) / (vp.xMax - vp.xMin)) * width;
        const py = height - ((y - vp.yMin) / (vp.yMax - vp.yMin)) * height;
        return { px, py };
    };

    const toMath = (px: number, py: number, width: number, height: number, vp: Viewport) => {
        const x = vp.xMin + (px / width) * (vp.xMax - vp.xMin);
        const y = vp.yMin + ((height - py) / height) * (vp.yMax - vp.yMin);
        return { x, y };
    };

    const drawGrid = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            width: number,
            height: number,
            vp: Viewport
        ) => {
            const dpr = window.devicePixelRatio || 1;
            ctx.clearRect(0, 0, width, height);
            ctx.lineWidth = 1;

            const zoomLevel = width / (vp.xMax - vp.xMin);
            const stepTargetPixels = 100 * dpr;
            const stepMath = stepTargetPixels / zoomLevel;

            const magnitude = Math.pow(10, Math.floor(Math.log10(stepMath)));
            let niceStep = magnitude;
            if (stepMath / magnitude >= 2) niceStep = magnitude * 2;
            if (stepMath / magnitude >= 5) niceStep = magnitude * 5;

            ctx.font = `${10 * dpr}px monospace`;
            ctx.fillStyle = '#9ca3af';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';

            const startX = Math.floor(vp.xMin / niceStep) * niceStep;
            for (let x = startX; x <= vp.xMax; x += niceStep) {
                const { px } = toPx(x, 0, width, height, vp);
                ctx.beginPath();
                if (Math.abs(x) < 1e-10) {
                    ctx.strokeStyle = theme === 'dark' ? '#e2e8f0' : '#374151';
                    ctx.lineWidth = 1.5;
                } else {
                    ctx.strokeStyle = theme === 'dark' ? '#27272a' : '#E5E7EB';
                    ctx.lineWidth = 1;
                }
                ctx.moveTo(px, 0);
                ctx.lineTo(px, height);
                ctx.stroke();

                if (Math.abs(x) > 1e-10) {
                    ctx.fillText(Number(x.toPrecision(6)).toString(), px, height - 20 * dpr);
                }
            }

            const startY = Math.floor(vp.yMin / niceStep) * niceStep;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';

            for (let y = startY; y <= vp.yMax; y += niceStep) {
                const { py } = toPx(0, y, width, height, vp);
                ctx.beginPath();
                if (Math.abs(y) < 1e-10) {
                    ctx.strokeStyle = theme === 'dark' ? '#e2e8f0' : '#374151';
                    ctx.lineWidth = 1.5;
                } else {
                    ctx.strokeStyle = theme === 'dark' ? '#27272a' : '#E5E7EB';
                    ctx.lineWidth = 1;
                }
                ctx.moveTo(0, py);
                ctx.lineTo(width, py);
                ctx.stroke();

                if (Math.abs(y) > 1e-10) {
                    ctx.fillText(Number(y.toPrecision(6)).toString(), width - 10 * dpr, py);
                }
            }
        },
        [theme]
    );

    // Fallback JS evaluator used only before the WASM binary finishes loading
    const evaluateFallbackMathJs = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            expr: string,
            color: string,
            width: number,
            height: number,
            vp: Viewport
        ) => {
        let code: math.EvalFunction;
        const isImplicit = expr.includes('=');
        try {
            if (isImplicit) {
                const parts = expr.split('=');
                code = math.compile(`(${parts[0]}) - (${parts[1]})`);
            } else {
                code = math.compile(expr);
            }
        } catch {
            return;
        }

        const dpr = window.devicePixelRatio || 1;
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 * dpr;

        if (isImplicit) {
            const stepPx = 6 * dpr;
            const resX = Math.ceil(width / stepPx);
            const resY = Math.ceil(height / stepPx);
            const dx = (vp.xMax - vp.xMin) / resX;
            const dy = (vp.yMax - vp.yMin) / resY;

            const values: number[][] = [];
            for (let i = 0; i <= resX; i++) {
                values[i] = [];
                const x = vp.xMin + i * dx;
                for (let j = 0; j <= resY; j++) {
                    const y = vp.yMin + j * dy;
                    try {
                        values[i][j] = code.evaluate({ x, y });
                    } catch {
                        values[i][j] = NaN;
                    }
                }
            }

            const interp = (v1: number, v2: number) =>
                Math.abs(v2 - v1) < 1e-9 ? 0.5 : (0 - v1) / (v2 - v1);

            for (let i = 0; i < resX; i++) {
                for (let j = 0; j < resY; j++) {
                    const x = vp.xMin + i * dx;
                    const y = vp.yMin + j * dy;
                    const v00 = values[i][j];
                    const v10 = values[i + 1][j];
                    const v11 = values[i + 1][j + 1];
                    const v01 = values[i][j + 1];

                    if (isNaN(v00) || isNaN(v10) || isNaN(v11) || isNaN(v01)) continue;

                    let caseIdx = 0;
                    if (v00 > 0) caseIdx |= 1;
                    if (v10 > 0) caseIdx |= 2;
                    if (v11 > 0) caseIdx |= 4;
                    if (v01 > 0) caseIdx |= 8;
                    if (caseIdx === 0 || caseIdx === 15) continue;

                    const getP0 = () => ({ x: x + dx * interp(v00, v10), y });
                    const getP1 = () => ({ x: x + dx, y: y + dy * interp(v10, v11) });
                    const getP2 = () => ({ x: x + dx * interp(v01, v11), y: y + dy });
                    const getP3 = () => ({ x, y: y + dy * interp(v00, v01) });

                    const drawLine = (
                        pA: { x: number; y: number },
                        pB: { x: number; y: number }
                    ) => {
                        const start = toPx(pA.x, pA.y, width, height, vp);
                        const end = toPx(pB.x, pB.y, width, height, vp);
                        ctx.moveTo(start.px, start.py);
                        ctx.lineTo(end.px, end.py);
                    };

                    switch (caseIdx) {
                        case 1: drawLine(getP3(), getP0()); break;
                        case 2: drawLine(getP0(), getP1()); break;
                        case 3: drawLine(getP3(), getP1()); break;
                        case 4: drawLine(getP1(), getP2()); break;
                        case 5: drawLine(getP3(), getP2()); drawLine(getP0(), getP1()); break;
                        case 6: drawLine(getP0(), getP2()); break;
                        case 7: drawLine(getP3(), getP2()); break;
                        case 8: drawLine(getP2(), getP3()); break;
                        case 9: drawLine(getP0(), getP2()); break;
                        case 10: drawLine(getP0(), getP3()); drawLine(getP1(), getP2()); break;
                        case 11: drawLine(getP1(), getP2()); break;
                        case 12: drawLine(getP3(), getP1()); break;
                        case 13: drawLine(getP0(), getP1()); break;
                        case 14: drawLine(getP3(), getP0()); break;
                    }
                }
            }
        } else {
            let firstPoint = true;
            let lastPy = 0;
            const xRange = vp.xMax - vp.xMin;
            for (let px = 0; px <= width; px += 2) {
                const x = vp.xMin + (px / width) * xRange;
                try {
                    const y = code.evaluate({ x });
                    if (typeof y === 'number' && isFinite(y)) {
                        const py = height - ((y - vp.yMin) / (vp.yMax - vp.yMin)) * height;
                        if (firstPoint || Math.abs(py - lastPy) > height) {
                            ctx.moveTo(px, py);
                            firstPoint = false;
                        } else {
                            ctx.lineTo(px, py);
                        }
                        lastPy = py;
                    } else {
                        firstPoint = true;
                    }
                } catch {
                    firstPoint = true;
                }
            }
        }
        ctx.stroke();
    }, []);

    const renderFrame = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const width = canvas.width;
        const height = canvas.height;
        const dpr = window.devicePixelRatio || 1;
        const vp = activeViewportRef.current;

        drawGrid(ctx, width, height, vp);

        if (eigenPlotWasm.isReady()) {
            const activeIds = new Set(equations.map((e) => e.id));
            eigenPlotWasm.pruneDeletedEquations(activeIds);

            const wasmVp = {
                xMin: vp.xMin,
                xMax: vp.xMax,
                yMin: vp.yMin,
                yMax: vp.yMax,
                widthPx: width,
                heightPx: height,
            };

            const visibleEquations = equations.filter(
                (eq) => eq.visible && eq.expression.trim().length > 0
            );
            const newFeatures: GraphFeaturePoint[] = [];

            for (const eq of visibleEquations) {
                const eqType = eigenPlotWasm.syncEquation(eq.id, eq.expression);
                if (eqType === 0) continue;

                const vertices = eigenPlotWasm.sampleEquationZeroCopy(eq.id, wasmVp);
                if (vertices && vertices.length >= 4) {
                    ctx.beginPath();
                    ctx.strokeStyle = eq.color;
                    ctx.lineWidth = 2.2 * dpr;
                    ctx.lineCap = 'round';

                    for (let i = 0; i + 3 < vertices.length; i += 4) {
                        ctx.moveTo(vertices[i], vertices[i + 1]);
                        ctx.lineTo(vertices[i + 2], vertices[i + 3]);
                    }
                    ctx.stroke();
                }

                eigenPlotWasm.computeFeatures(eq.id, eq.color, wasmVp, newFeatures);
            }

            // Compute pairwise intersections between visible explicit curves
            for (let i = 0; i < visibleEquations.length; i++) {
                for (let j = i + 1; j < visibleEquations.length; j++) {
                    eigenPlotWasm.computeIntersections(
                        visibleEquations[i].id,
                        visibleEquations[j].id,
                        '#10b981',
                        wasmVp,
                        newFeatures
                    );
                }
            }

            featurePointsRef.current = newFeatures;

            // Draw critical points (roots, extrema, y-intercepts, intersections)
            for (const fp of newFeatures) {
                ctx.beginPath();
                ctx.arc(fp.px, fp.py, 4.5 * dpr, 0, Math.PI * 2);
                ctx.fillStyle = theme === 'dark' ? '#18181b' : '#ffffff';
                ctx.fill();
                ctx.lineWidth = 2 * dpr;
                ctx.strokeStyle = fp.color;
                ctx.stroke();
            }
        } else {
            for (const eq of equations) {
                if (eq.visible && eq.expression.trim()) {
                    evaluateFallbackMathJs(ctx, eq.expression, eq.color, width, height, vp);
                }
            }
        }
    }, [equations, theme, drawGrid, evaluateFallbackMathJs]);

    const scheduleRender = useCallback(() => {
        if (rafIdRef.current !== null) return;
        rafIdRef.current = requestAnimationFrame(() => {
            rafIdRef.current = null;
            renderFrame();
        });
    }, [renderFrame]);

    const handleResize = useCallback(() => {
        if (!canvasRef.current || !containerRef.current) return;
        const { width, height } = containerRef.current.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        canvasRef.current.width = width * dpr;
        canvasRef.current.height = height * dpr;
        canvasRef.current.style.width = `${width}px`;
        canvasRef.current.style.height = `${height}px`;
        renderFrame();
    }, [renderFrame]);

    useEffect(() => {
        window.addEventListener('resize', handleResize);
        handleResize();
        return () => window.removeEventListener('resize', handleResize);
    }, [handleResize]);

    useEffect(() => {
        renderFrame();
    }, [equations, viewport, theme, wasmReady, renderFrame]);

    // High-frequency pointer interactions (120fps without React state thrashing)
    const isDragging = useRef(false);
    const lastMousePos = useRef({ x: 0, y: 0 });

    const onMouseDown = (e: React.MouseEvent) => {
        isDragging.current = true;
        lastMousePos.current = { x: e.clientX, y: e.clientY };
        setHoveredFeature(null);
    };

    const onMouseMove = (e: React.MouseEvent) => {
        if (!canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();

        if (!isDragging.current) {
            // Hit-test critical points (roots, extrema, intersections)
            const dpr = window.devicePixelRatio || 1;
            const mousePx = (e.clientX - rect.left) * dpr;
            const mousePy = (e.clientY - rect.top) * dpr;
            const hitRadius = 10 * dpr;

            let closest: GraphFeaturePoint | null = null;
            let bestDist = hitRadius;
            for (const fp of featurePointsRef.current) {
                const dist = Math.hypot(fp.px - mousePx, fp.py - mousePy);
                if (dist < bestDist) {
                    bestDist = dist;
                    closest = fp;
                }
            }
            setHoveredFeature(closest);
            return;
        }

        const dxPx = e.clientX - lastMousePos.current.x;
        const dyPx = e.clientY - lastMousePos.current.y;
        const vp = activeViewportRef.current;

        const scaleX = (vp.xMax - vp.xMin) / rect.width;
        const scaleY = (vp.yMax - vp.yMin) / rect.height;

        const dxMath = dxPx * scaleX;
        const dyMath = -dyPx * scaleY;

        activeViewportRef.current = {
            xMin: vp.xMin - dxMath,
            xMax: vp.xMax - dxMath,
            yMin: vp.yMin - dyMath,
            yMax: vp.yMax - dyMath,
        };

        lastMousePos.current = { x: e.clientX, y: e.clientY };
        scheduleRender();
    };

    const onMouseUp = () => {
        if (isDragging.current) {
            isDragging.current = false;
            // Sync final viewport back to React context once drag ends
            setViewport(activeViewportRef.current);
        }
    };

    const onWheel = (e: React.WheelEvent) => {
        e.preventDefault();
        if (!canvasRef.current) return;

        const zoomIntensity = 0.1;
        const factor = e.deltaY > 0 ? 1 + zoomIntensity : 1 - zoomIntensity;
        const rect = canvasRef.current.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const vp = activeViewportRef.current;
        const currentWidth = vp.xMax - vp.xMin;
        const projectedWidth = currentWidth * factor;
        if (projectedWidth < 1e-12 || projectedWidth > 1e12) return;

        const { x: cx, y: cy } = toMath(mouseX, mouseY, rect.width, rect.height, vp);

        const nextVp: Viewport = {
            xMin: cx - (cx - vp.xMin) * factor,
            xMax: cx + (vp.xMax - cx) * factor,
            yMin: cy - (cy - vp.yMin) * factor,
            yMax: cy + (vp.yMax - cy) * factor,
        };

        activeViewportRef.current = nextVp;
        scheduleRender();
        setViewport(nextVp);
    };

    return (
        <div
            ref={containerRef}
            className="relative w-full h-full cursor-move select-none"
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseUp}
            onWheel={onWheel}
        >
            <canvas ref={canvasRef} className="block w-full h-full" />

            {hoveredFeature && (
                <div
                    className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-card/95 px-2.5 py-1.5 text-xs shadow-md backdrop-blur-sm"
                    style={{
                        left: `${hoveredFeature.px / (window.devicePixelRatio || 1)}px`,
                        top: `${hoveredFeature.py / (window.devicePixelRatio || 1) - 10}px`,
                    }}
                >
                    <div className="font-semibold text-foreground">
                        {FEATURE_LABELS[hoveredFeature.type]}
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                        ({Number(hoveredFeature.mathX.toFixed(4))},{' '}
                        {Number(hoveredFeature.mathY.toFixed(4))})
                    </div>
                </div>
            )}
        </div>
    );
}

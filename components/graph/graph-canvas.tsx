'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { useGraph, type Viewport } from '@/hooks/use-graph';
import {
    eigenPlotWasm,
    FeaturePointType,
    type GraphFeaturePoint,
} from '@/lib/wasm-engine';
import {
    compileExplicitForFeatures,
    computeJsFeaturePoints,
    type CompiledExplicitFn,
} from '@/lib/feature-points';
import * as math from 'mathjs';

const FEATURE_LABELS: Record<FeaturePointType, string> = {
    [FeaturePointType.ROOT]: 'X-Intercept (Root)',
    [FeaturePointType.EXTREMUM]: 'Extremum',
    [FeaturePointType.Y_INTERCEPT]: 'Y-Intercept',
    [FeaturePointType.INTERSECTION]: 'Intersection',
};

interface PinnedPoint {
    mathX: number;
    mathY: number;
    type: FeaturePointType;
    color: string;
}

function formatCoord(n: number): string {
    if (Math.abs(n) < 1e-9) return '0';
    return Number(n.toFixed(4)).toString();
}

export function GraphCanvas({ theme }: { theme?: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const { equations, viewport, setViewport } = useGraph();

    // Mutable viewport ref prevents full React Context re-renders during 120fps mouse pan/wheel
    const activeViewportRef = useRef<Viewport>(viewport);
    const rafIdRef = useRef<number | null>(null);
    const featurePointsRef = useRef<GraphFeaturePoint[]>([]);
    const dprRef = useRef<number>(1);
    const [wasmReady, setWasmReady] = useState(false);
    const [hoveredFeature, setHoveredFeature] = useState<{
        point: GraphFeaturePoint;
        cssX: number;
        cssY: number;
    } | null>(null);
    const [pinnedPoints, setPinnedPoints] = useState<PinnedPoint[]>([]);
    const [isHoveringPoint, setIsHoveringPoint] = useState(false);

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

    // Clear pinned points if equations change significantly or user presses Escape
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setPinnedPoints([]);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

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
            dprRef.current = dpr;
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

    // Fallback JS evaluator used when the WASM binary is not yet built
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
            let rhsExpr = expr.trim();
            let isImplicit = false;

            if (rhsExpr.includes('=')) {
                const parts = rhsExpr.split('=');
                if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return;
                const lhs = parts[0].trim().toLowerCase();
                if (lhs === 'y' || lhs === 'f(x)' || lhs === 'g(x)' || lhs === 'h(x)') {
                    rhsExpr = parts[1].trim();
                } else {
                    isImplicit = true;
                    rhsExpr = `(${parts[0]}) - (${parts[1]})`;
                }
            }

            try {
                code = math.compile(rhsExpr);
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
                            values[i][j] = code.evaluate({ x, y, ln: Math.log, sgn: Math.sign });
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
                        const y = code.evaluate({ x, ln: Math.log, sgn: Math.sign });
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
        },
        []
    );

    const drawFeatureDots = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            points: GraphFeaturePoint[],
            dpr: number
        ) => {
            for (const fp of points) {
                const isIntersection = fp.type === FeaturePointType.INTERSECTION;
                ctx.beginPath();
                ctx.arc(fp.px, fp.py, (isIntersection ? 5 : 4.2) * dpr, 0, Math.PI * 2);
                ctx.fillStyle = theme === 'dark' ? '#18181b' : '#ffffff';
                ctx.fill();
                ctx.lineWidth = 2 * dpr;
                ctx.strokeStyle = fp.color;
                ctx.stroke();
            }
        },
        [theme]
    );

    const renderFrame = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const width = canvas.width;
        const height = canvas.height;
        const dpr = window.devicePixelRatio || 1;
        dprRef.current = dpr;
        const vp = activeViewportRef.current;

        drawGrid(ctx, width, height, vp);

        const visibleEquations = equations.filter(
            (eq) => eq.visible && eq.expression.trim().length > 0
        );
        let newFeatures: GraphFeaturePoint[] = [];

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

            // Pairwise intersections between visible curves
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
        } else {
            const compiledExplicit: CompiledExplicitFn[] = [];
            for (const eq of visibleEquations) {
                evaluateFallbackMathJs(ctx, eq.expression, eq.color, width, height, vp);
                const compiled = compileExplicitForFeatures(eq.id, eq.expression, eq.color);
                if (compiled) compiledExplicit.push(compiled);
            }

            newFeatures = computeJsFeaturePoints(compiledExplicit, vp, width, height);
        }

        featurePointsRef.current = newFeatures;
        drawFeatureDots(ctx, newFeatures, dpr);
    }, [equations, drawGrid, evaluateFallbackMathJs, drawFeatureDots]);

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
        dprRef.current = dpr;
        canvasRef.current.width = width * dpr;
        canvasRef.current.height = height * dpr;
        canvasRef.current.style.width = `${width}px`;
        canvasRef.current.style.height = `${height}px`;
        renderFrame();
    }, [renderFrame]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        handleResize();

        const observer = new ResizeObserver(() => {
            handleResize();
        });
        observer.observe(container);
        window.addEventListener('resize', handleResize);

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', handleResize);
        };
    }, [handleResize]);

    useEffect(() => {
        renderFrame();
    }, [equations, viewport, theme, wasmReady, renderFrame]);

    // High-frequency pointer interactions (120fps without React state thrashing)
    const isDragging = useRef(false);
    const didDrag = useRef(false);
    const lastMousePos = useRef({ x: 0, y: 0 });

    const findNearestFeature = (clientX: number, clientY: number): GraphFeaturePoint | null => {
        if (!canvasRef.current) return null;
        const rect = canvasRef.current.getBoundingClientRect();
        const dpr = dprRef.current;
        const mousePx = (clientX - rect.left) * dpr;
        const mousePy = (clientY - rect.top) * dpr;
        const hitRadius = 11 * dpr;

        let closest: GraphFeaturePoint | null = null;
        let bestDist = hitRadius;
        for (const fp of featurePointsRef.current) {
            const dist = Math.hypot(fp.px - mousePx, fp.py - mousePy);
            if (dist < bestDist) {
                bestDist = dist;
                closest = fp;
            }
        }
        return closest;
    };

    const onMouseDown = (e: React.MouseEvent) => {
        isDragging.current = true;
        didDrag.current = false;
        lastMousePos.current = { x: e.clientX, y: e.clientY };
        setHoveredFeature(null);
    };

    const onMouseMove = (e: React.MouseEvent) => {
        if (!canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();

        if (!isDragging.current) {
            const closest = findNearestFeature(e.clientX, e.clientY);
            if (closest) {
                const dpr = dprRef.current || 1;
                setHoveredFeature({
                    point: closest,
                    cssX: closest.px / dpr,
                    cssY: closest.py / dpr,
                });
                setIsHoveringPoint(true);
            } else {
                setHoveredFeature(null);
                setIsHoveringPoint(false);
            }
            return;
        }

        const dxPx = e.clientX - lastMousePos.current.x;
        const dyPx = e.clientY - lastMousePos.current.y;
        if (Math.abs(dxPx) > 2 || Math.abs(dyPx) > 2) {
            didDrag.current = true;
        }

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

    const onMouseUp = (e: React.MouseEvent) => {
        if (isDragging.current) {
            isDragging.current = false;
            if (didDrag.current) {
                setViewport(activeViewportRef.current);
            } else {
                // Click without dragging: toggle pinned coordinate pill if clicking a feature dot
                const clicked = findNearestFeature(e.clientX, e.clientY);
                if (clicked) {
                    setPinnedPoints((prev) => {
                        const existsIdx = prev.findIndex(
                            (p) =>
                                p.type === clicked.type &&
                                Math.abs(p.mathX - clicked.mathX) < 1e-4 &&
                                Math.abs(p.mathY - clicked.mathY) < 1e-4
                        );
                        if (existsIdx >= 0) {
                            return prev.filter((_, idx) => idx !== existsIdx);
                        }
                        return [
                            ...prev,
                            {
                                mathX: clicked.mathX,
                                mathY: clicked.mathY,
                                type: clicked.type,
                                color: clicked.color,
                            },
                        ];
                    });
                }
            }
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
            className={`relative w-full h-full select-none ${
                isHoveringPoint ? 'cursor-pointer' : 'cursor-move'
            }`}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={() => {
                if (isDragging.current && didDrag.current) {
                    setViewport(activeViewportRef.current);
                }
                isDragging.current = false;
                setHoveredFeature(null);
                setIsHoveringPoint(false);
            }}
            onWheel={onWheel}
        >
            <canvas ref={canvasRef} className="block w-full h-full" />

            {/* Pinned Desmos-style coordinate labels */}
            {pinnedPoints.map((pt, idx) => {
                const xSpan = viewport.xMax - viewport.xMin;
                const ySpan = viewport.yMax - viewport.yMin;
                if (
                    pt.mathX < viewport.xMin ||
                    pt.mathX > viewport.xMax ||
                    pt.mathY < viewport.yMin ||
                    pt.mathY > viewport.yMax ||
                    xSpan <= 0 ||
                    ySpan <= 0
                ) {
                    return null;
                }
                const leftPct = ((pt.mathX - viewport.xMin) / xSpan) * 100;
                const topPct = (1 - (pt.mathY - viewport.yMin) / ySpan) * 100;

                return (
                    <div
                        key={`${pt.type}-${idx}-${pt.mathX}`}
                        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-md border border-border bg-card/95 px-2 py-1 text-[11px] shadow-sm backdrop-blur-sm"
                        style={{
                            left: `${leftPct}%`,
                            top: `${topPct}%`,
                        }}
                    >
                        <div className="flex items-center gap-1.5 font-mono text-foreground">
                            <span
                                className="size-2 rounded-full shrink-0"
                                style={{ backgroundColor: pt.color }}
                            />
                            <span>
                                ({formatCoord(pt.mathX)}, {formatCoord(pt.mathY)})
                            </span>
                        </div>
                    </div>
                );
            })}

            {/* Hover coordinate tooltip */}
            {hoveredFeature && (
                <div
                    className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border border-border bg-card/95 px-2.5 py-1.5 text-xs shadow-md backdrop-blur-sm"
                    style={{
                        left: `${hoveredFeature.cssX}px`,
                        top: `${hoveredFeature.cssY - 10}px`,
                    }}
                >
                    <div className="flex items-center gap-1.5 font-semibold text-foreground">
                        <span
                            className="size-2 rounded-full"
                            style={{ backgroundColor: hoveredFeature.point.color }}
                        />
                        <span>{FEATURE_LABELS[hoveredFeature.point.type]}</span>
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                        ({formatCoord(hoveredFeature.point.mathX)},{' '}
                        {formatCoord(hoveredFeature.point.mathY)})
                    </div>
                </div>
            )}
        </div>
    );
}

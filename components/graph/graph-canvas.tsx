'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { useGraph, type Equation, type Viewport } from '@/hooks/use-graph';
import {
    eigenPlotWasm,
    FeaturePointType,
    type GraphFeaturePoint,
} from '@/lib/wasm-engine';
import {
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

interface CompiledJsEntry {
    expression: string;
    code: math.EvalFunction | null;
    codeQ?: math.EvalFunction | null;
    kind: 'explicit' | 'implicit' | 'polar' | 'vector_field' | 'slope_field' | 'invalid';
    evalX: ((x: number) => number) | null;
}

function trySplitVectorFieldExpr(expr: string): [string, string] | null {
    const trimmed = expr.trim();
    let inner = '';
    if (/^vec\s*\(/i.test(trimmed) && trimmed.endsWith(')')) {
        inner = trimmed.slice(trimmed.indexOf('(') + 1, -1);
    } else if (/^field\s*\(/i.test(trimmed) && trimmed.endsWith(')')) {
        inner = trimmed.slice(trimmed.indexOf('(') + 1, -1);
    } else if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        inner = trimmed.slice(1, -1);
    } else {
        return null;
    }

    let depth = 0;
    let commaIdx = -1;
    for (let i = 0; i < inner.length; i++) {
        const ch = inner[i];
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        else if (ch === ')' || ch === ']' || ch === '}') depth--;
        else if (ch === ',' && depth === 0) {
            if (commaIdx !== -1) return null;
            commaIdx = i;
        }
    }
    if (commaIdx === -1) return null;
    const p = inner.slice(0, commaIdx).trim();
    const q = inner.slice(commaIdx + 1).trim();
    return p && q ? [p, q] : null;
}

function formatCoord(n: number): string {
    if (Math.abs(n) < 1e-9) return '0';
    return Number(n.toFixed(4)).toString();
}

function formatAxisTick(n: number): string {
    if (Math.abs(n) < 1e-12) return '0';
    const abs = Math.abs(n);
    if (abs >= 1e6 || abs < 1e-4) {
        return n.toExponential(1);
    }
    return Number(n.toPrecision(6)).toString();
}

function isValidViewport(vp: Viewport): boolean {
    return (
        Number.isFinite(vp.xMin) &&
        Number.isFinite(vp.xMax) &&
        Number.isFinite(vp.yMin) &&
        Number.isFinite(vp.yMax) &&
        vp.xMax > vp.xMin &&
        vp.yMax > vp.yMin
    );
}

/**
 * Enforces a 1:1 square aspect ratio (pxPerUnitX === pxPerUnitY) so circles,
 * hearts, and y = x (45°) never stretch on widescreen or resized canvases.
 */
function matchCanvasAspect(vp: Viewport, width: number, height: number): Viewport {
    if (width <= 0 || height <= 0 || !isValidViewport(vp)) return vp;
    const aspect = width / height;
    const ySpan = vp.yMax - vp.yMin;
    const targetXSpan = ySpan * aspect;
    const cx = 0.5 * (vp.xMin + vp.xMax);
    return {
        xMin: cx - 0.5 * targetXSpan,
        xMax: cx + 0.5 * targetXSpan,
        yMin: vp.yMin,
        yMax: vp.yMax,
    };
}

export function GraphCanvas({ theme }: { theme?: string }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const { equations, viewport, setViewport } = useGraph();

    // Mutable refs keep 60-120 FPS rendering completely off the React render path during pan/zoom
    const activeViewportRef = useRef<Viewport>(viewport);
    const equationsRef = useRef<Equation[]>(equations);
    const themeRef = useRef<string | undefined>(theme);
    const jsCompileCacheRef = useRef<Map<string, CompiledJsEntry>>(new Map());
    const rafIdRef = useRef<number | null>(null);
    const featurePointsRef = useRef<GraphFeaturePoint[]>([]);
    const pinnedPointsRef = useRef<PinnedPoint[]>([]);
    const dprRef = useRef<number>(1);

    // Track active gestures so we defer heavy feature/intersection solving & React commits until gesture settles
    const isDraggingRef = useRef(false);
    const didDragRef = useRef(false);
    const isWheelZoomingRef = useRef(false);
    const wheelSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lastMousePosRef = useRef({ x: 0, y: 0 });
    const touchStateRef = useRef<{
        mode: 'none' | 'pan' | 'pinch';
        didMove: boolean;
        lastX: number;
        lastY: number;
        lastDist: number;
    }>({ mode: 'none', didMove: false, lastX: 0, lastY: 0, lastDist: 0 });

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

    // Keep refs synced with React state ONLY when not actively panning/zooming
    useEffect(() => {
        equationsRef.current = equations;
    }, [equations]);

    useEffect(() => {
        themeRef.current = theme;
    }, [theme]);

    useEffect(() => {
        if (!isDraggingRef.current && !isWheelZoomingRef.current && isValidViewport(viewport)) {
            const canvas = canvasRef.current;
            if (canvas && canvas.width > 0 && canvas.height > 0) {
                activeViewportRef.current = matchCanvasAspect(viewport, canvas.width, canvas.height);
            } else {
                activeViewportRef.current = viewport;
            }
        }
    }, [viewport]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setPinnedPoints([]);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const getCompiledJs = useCallback((eq: Equation): CompiledJsEntry => {
        const cached = jsCompileCacheRef.current.get(eq.id);
        if (cached && cached.expression === eq.expression) {
            return cached;
        }

        const trimmed = eq.expression.trim();
        if (!trimmed) {
            const empty: CompiledJsEntry = {
                expression: eq.expression,
                code: null,
                kind: 'invalid',
                evalX: null,
            };
            jsCompileCacheRef.current.set(eq.id, empty);
            return empty;
        }

        const vecParts = trySplitVectorFieldExpr(trimmed);
        if (vecParts) {
            try {
                const entry: CompiledJsEntry = {
                    expression: eq.expression,
                    code: math.compile(vecParts[0]),
                    codeQ: math.compile(vecParts[1]),
                    kind: 'vector_field',
                    evalX: null,
                };
                jsCompileCacheRef.current.set(eq.id, entry);
                return entry;
            } catch {
                const failed: CompiledJsEntry = {
                    expression: eq.expression,
                    code: null,
                    kind: 'invalid',
                    evalX: null,
                };
                jsCompileCacheRef.current.set(eq.id, failed);
                return failed;
            }
        }

        let rhsExpr = trimmed;
        let kind: CompiledJsEntry['kind'] = 'explicit';

        if (trimmed.includes('=')) {
            const parts = trimmed.split('=');
            if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
                const invalid: CompiledJsEntry = {
                    expression: eq.expression,
                    code: null,
                    kind: 'invalid',
                    evalX: null,
                };
                jsCompileCacheRef.current.set(eq.id, invalid);
                return invalid;
            }
            const lhs = parts[0].trim().toLowerCase();
            if (lhs === 'dy/dx' || lhs === "y'" || lhs === 'dy/dt') {
                kind = 'slope_field';
                rhsExpr = parts[1].trim();
            } else if (lhs === 'r' || lhs === 'r(theta)') {
                kind = 'polar';
                rhsExpr = parts[1].trim();
            } else if (lhs === 'y' || lhs === 'f(x)' || lhs === 'g(x)' || lhs === 'h(x)') {
                kind = 'explicit';
                rhsExpr = parts[1].trim();
            } else {
                kind = 'implicit';
                rhsExpr = `(${parts[0]}) - (${parts[1]})`;
            }
        }

        try {
            const code = math.compile(rhsExpr);
            const scope = { x: 0, y: 0, theta: 0, t: 0, ln: Math.log, sgn: Math.sign };
            const evalX =
                kind === 'explicit'
                    ? (x: number) => {
                          scope.x = x;
                          try {
                              const res = code.evaluate(scope);
                              return typeof res === 'number' && Number.isFinite(res) ? res : NaN;
                          } catch {
                              return NaN;
                          }
                      }
                    : null;
            const entry: CompiledJsEntry = {
                expression: eq.expression,
                code,
                kind,
                evalX,
            };
            jsCompileCacheRef.current.set(eq.id, entry);
            return entry;
        } catch {
            const failed: CompiledJsEntry = {
                expression: eq.expression,
                code: null,
                kind: 'invalid',
                evalX: null,
            };
            jsCompileCacheRef.current.set(eq.id, failed);
            return failed;
        }
    }, []);

    const drawGrid = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            width: number,
            height: number,
            vp: Viewport
        ) => {
            const dpr = dprRef.current;
            const currentTheme = themeRef.current;
            ctx.clearRect(0, 0, width, height);

            const xSpan = vp.xMax - vp.xMin;
            const ySpan = vp.yMax - vp.yMin;
            if (xSpan <= 0 || ySpan <= 0 || !Number.isFinite(xSpan) || !Number.isFinite(ySpan)) {
                return;
            }

            const computeNiceStep = (span: number, pixels: number) => {
                const targetLines = Math.max(2, pixels / (100 * dpr));
                const rawStep = span / targetLines;
                if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
                const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
                const norm = rawStep / mag;
                if (norm >= 5) return mag * 5;
                if (norm >= 2) return mag * 2;
                return mag;
            };

            const step = computeNiceStep(ySpan, height);
            const stepX = step;
            const stepY = step;

            const gridColor = currentTheme === 'dark' ? '#27272a' : '#E5E7EB';
            const axisColor = currentTheme === 'dark' ? '#e2e8f0' : '#374151';

            ctx.font = `${10 * dpr}px monospace`;
            ctx.fillStyle = '#9ca3af';

            // Vertical grid lines (integer-indexed to prevent floating-point drift on deep zoom)
            const kStartX = Math.floor(vp.xMin / stepX);
            const kEndX = Math.min(kStartX + 80, Math.ceil(vp.xMax / stepX));
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';

            ctx.beginPath();
            ctx.strokeStyle = gridColor;
            ctx.lineWidth = 1;
            let axisPxX: number | null = null;

            for (let k = kStartX; k <= kEndX; k++) {
                const x = k * stepX;
                const px = ((x - vp.xMin) / xSpan) * width;
                if (k === 0) {
                    axisPxX = px;
                } else {
                    ctx.moveTo(px, 0);
                    ctx.lineTo(px, height);
                    ctx.fillText(formatAxisTick(x), px, height - 20 * dpr);
                }
            }
            ctx.stroke();

            // Horizontal grid lines
            const kStartY = Math.floor(vp.yMin / stepY);
            const kEndY = Math.min(kStartY + 80, Math.ceil(vp.yMax / stepY));
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';

            ctx.beginPath();
            ctx.strokeStyle = gridColor;
            ctx.lineWidth = 1;
            let axisPxY: number | null = null;

            for (let k = kStartY; k <= kEndY; k++) {
                const y = k * stepY;
                const py = height - ((y - vp.yMin) / ySpan) * height;
                if (k === 0) {
                    axisPxY = py;
                } else {
                    ctx.moveTo(0, py);
                    ctx.lineTo(width, py);
                    ctx.fillText(formatAxisTick(y), width - 10 * dpr, py);
                }
            }
            ctx.stroke();

            // Draw X & Y Axes cleanly on top
            if (axisPxX !== null || axisPxY !== null) {
                ctx.beginPath();
                ctx.strokeStyle = axisColor;
                ctx.lineWidth = 1.5 * dpr;
                if (axisPxX !== null) {
                    ctx.moveTo(axisPxX, 0);
                    ctx.lineTo(axisPxX, height);
                }
                if (axisPxY !== null) {
                    ctx.moveTo(0, axisPxY);
                    ctx.lineTo(width, axisPxY);
                }
                ctx.stroke();
            }
        },
        []
    );

    // Fast cached JS fallback evaluator (0 AST recompilations per frame, clipped Y for safe deep zoom)
    const evaluateFallbackMathJs = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            entry: CompiledJsEntry,
            color: string,
            width: number,
            height: number,
            vp: Viewport,
            isInteracting: boolean
        ) => {
            if (!entry.code) return;

            const dpr = dprRef.current;
            const xSpan = vp.xMax - vp.xMin;
            const ySpan = vp.yMax - vp.yMin;
            if (xSpan <= 0 || ySpan <= 0) return;

            ctx.beginPath();
            ctx.strokeStyle = color;
            ctx.lineWidth = 2 * dpr;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (entry.kind === 'vector_field' || entry.kind === 'slope_field') {
                // Anchor quiver arrows to world-space lattice coordinates so they stay
                // locked to the coordinate plane when panning and zoom smoothly without jumping.
                const targetSpacingPx = 68 * dpr;
                const rawStep = (ySpan * targetSpacingPx) / Math.max(1, height);
                const mag = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1e-12))));
                const norm = rawStep / mag;
                const gridStep =
                    norm >= 5 ? mag * 5 : norm >= 2 ? mag * 2 : mag;

                const startX = Math.floor(vp.xMin / gridStep) * gridStep;
                const endX = Math.ceil(vp.xMax / gridStep) * gridStep;
                const startY = Math.floor(vp.yMin / gridStep) * gridStep;
                const endY = Math.ceil(vp.yMax / gridStep) * gridStep;

                const cellPx = Math.min(
                    (gridStep / xSpan) * width,
                    (gridStep / ySpan) * height
                );
                const scope = { x: 0, y: 0, ln: Math.log, sgn: Math.sign };

                const evalVec = (x: number, y: number): [number, number] => {
                    scope.x = x;
                    scope.y = y;
                    try {
                        if (entry.kind === 'slope_field') {
                            const slope = entry.code!.evaluate(scope);
                            return typeof slope === 'number' && Number.isFinite(slope)
                                ? [1, slope]
                                : [NaN, NaN];
                        }
                        const vx = entry.code!.evaluate(scope);
                        const vy = entry.codeQ!.evaluate(scope);
                        return typeof vx === 'number' &&
                            typeof vy === 'number' &&
                            Number.isFinite(vx) &&
                            Number.isFinite(vy)
                            ? [vx, vy]
                            : [NaN, NaN];
                    } catch {
                        return [NaN, NaN];
                    }
                };

                ctx.lineWidth = 1.4 * dpr;
                for (let x = startX; x <= endX + gridStep * 0.25; x += gridStep) {
                    const cx = ((x - vp.xMin) / xSpan) * width;
                    for (let y = startY; y <= endY + gridStep * 0.25; y += gridStep) {
                        const [vx, vy] = evalVec(x, y);
                        if (!Number.isFinite(vx) || !Number.isFinite(vy)) continue;

                        const spx = (vx / xSpan) * width;
                        const spy = -(vy / ySpan) * height;
                        const smag = Math.hypot(spx, spy);
                        if (smag < 1e-9) continue;

                        const ux = spx / smag;
                        const uy = spy / smag;
                        const rawMag = Math.hypot(vx, vy);
                        const arrowLen = cellPx * (0.36 + 0.34 * Math.tanh(rawMag * 0.35));

                        const cy = height - ((y - vp.yMin) / ySpan) * height;
                        const x0 = cx - 0.5 * arrowLen * ux;
                        const y0 = cy - 0.5 * arrowLen * uy;
                        const x1 = cx + 0.5 * arrowLen * ux;
                        const y1 = cy + 0.5 * arrowLen * uy;

                        ctx.moveTo(x0, y0);
                        ctx.lineTo(x1, y1);

                        const headLen = arrowLen * 0.28;
                        const cosA = -0.88294759285;
                        const sinA = 0.46947156278;
                        ctx.moveTo(x1, y1);
                        ctx.lineTo(x1 + headLen * (ux * cosA - uy * sinA), y1 + headLen * (ux * sinA + uy * cosA));
                        ctx.moveTo(x1, y1);
                        ctx.lineTo(x1 + headLen * (ux * cosA + uy * sinA), y1 + headLen * (-ux * sinA + uy * cosA));
                    }
                }
            } else if (entry.kind === 'polar') {
                const steps = isInteracting ? 360 : 900;
                const thetaMax = 4 * Math.PI;
                const dTheta = thetaMax / steps;
                const scope = { theta: 0, t: 0, x: 0, ln: Math.log, sgn: Math.sign };
                const invXSpan = width / xSpan;
                const invYSpan = height / ySpan;

                let hasPrev = false;
                for (let i = 0; i <= steps; i++) {
                    const theta = i * dTheta;
                    scope.theta = theta;
                    scope.t = theta;
                    try {
                        const r = entry.code.evaluate(scope);
                        if (typeof r === 'number' && Number.isFinite(r)) {
                            const px = (r * Math.cos(theta) - vp.xMin) * invXSpan;
                            const py = height - (r * Math.sin(theta) - vp.yMin) * invYSpan;
                            if (!hasPrev) {
                                ctx.moveTo(px, py);
                                hasPrev = true;
                            } else {
                                ctx.lineTo(px, py);
                            }
                        } else {
                            hasPrev = false;
                        }
                    } catch {
                        hasPrev = false;
                    }
                }
            } else if (entry.kind === 'implicit') {
                // Adaptive grid: fast 12px cells while dragging/zooming, crisp 4px + 2x2 sub-cell refinement when settled
                const stepPx = (isInteracting ? 12 : 4) * dpr;
                const resX = Math.min(360, Math.max(8, Math.ceil(width / stepPx)));
                const resY = Math.min(260, Math.max(8, Math.ceil(height / stepPx)));
                const dx = xSpan / resX;
                const dy = ySpan / resY;
                const scope = { x: 0, y: 0, ln: Math.log, sgn: Math.sign };

                const evalImplicit = (x: number, y: number): number => {
                    scope.x = x;
                    scope.y = y;
                    try {
                        const val = entry.code!.evaluate(scope);
                        return typeof val === 'number' ? val : NaN;
                    } catch {
                        return NaN;
                    }
                };

                const stride = resY + 1;
                const values = new Float64Array((resX + 1) * stride);

                for (let i = 0; i <= resX; i++) {
                    const gx = vp.xMin + i * dx;
                    const base = i * stride;
                    for (let j = 0; j <= resY; j++) {
                        values[base + j] = evalImplicit(gx, vp.yMin + j * dy);
                    }
                }

                const invXSpan = width / xSpan;
                const invYSpan = height / ySpan;

                const refineEdge = (
                    ax: number,
                    ay: number,
                    va: number,
                    bx: number,
                    by: number,
                    vb: number
                ): [number, number] => {
                    if (isInteracting) {
                        const denom = vb - va;
                        const t = Math.abs(denom) < 1e-12 ? 0.5 : Math.max(0, Math.min(1, -va / denom));
                        return [
                            (ax + t * (bx - ax) - vp.xMin) * invXSpan,
                            height - (ay + t * (by - ay) - vp.yMin) * invYSpan,
                        ];
                    }
                    let loX = ax;
                    let loY = ay;
                    let loV = va;
                    let hiX = bx;
                    let hiY = by;
                    let hiV = vb;
                    for (let iter = 0; iter < 4; iter++) {
                        const mx = 0.5 * (loX + hiX);
                        const my = 0.5 * (loY + hiY);
                        const mv = evalImplicit(mx, my);
                        if (!Number.isFinite(mv)) break;
                        if (loV * mv <= 0) {
                            hiX = mx;
                            hiY = my;
                            hiV = mv;
                        } else {
                            loX = mx;
                            loY = my;
                            loV = mv;
                        }
                    }
                    const denom = hiV - loV;
                    const t = Math.abs(denom) < 1e-12 ? 0.5 : Math.max(0, Math.min(1, -loV / denom));
                    return [
                        (loX + t * (hiX - loX) - vp.xMin) * invXSpan,
                        height - (loY + t * (hiY - loY) - vp.yMin) * invYSpan,
                    ];
                };

                const emitCell = (
                    cx0: number,
                    cy0: number,
                    cdx: number,
                    cdy: number,
                    v00: number,
                    v10: number,
                    v11: number,
                    v01: number
                ) => {
                    if (
                        !Number.isFinite(v00) ||
                        !Number.isFinite(v10) ||
                        !Number.isFinite(v11) ||
                        !Number.isFinite(v01)
                    ) {
                        return;
                    }
                    let caseIdx = 0;
                    if (v00 > 0) caseIdx |= 1;
                    if (v10 > 0) caseIdx |= 2;
                    if (v11 > 0) caseIdx |= 4;
                    if (v01 > 0) caseIdx |= 8;
                    if (caseIdx === 0 || caseIdx === 15) return;

                    const p0 = () => refineEdge(cx0, cy0, v00, cx0 + cdx, cy0, v10);
                    const p1 = () => refineEdge(cx0 + cdx, cy0, v10, cx0 + cdx, cy0 + cdy, v11);
                    const p2 = () => refineEdge(cx0, cy0 + cdy, v01, cx0 + cdx, cy0 + cdy, v11);
                    const p3 = () => refineEdge(cx0, cy0, v00, cx0, cy0 + cdy, v01);

                    const seg = (a: [number, number], b: [number, number]) => {
                        ctx.moveTo(a[0], a[1]);
                        ctx.lineTo(b[0], b[1]);
                    };

                    switch (caseIdx) {
                        case 1:
                        case 14:
                            seg(p3(), p0());
                            break;
                        case 2:
                        case 13:
                            seg(p0(), p1());
                            break;
                        case 3:
                        case 12:
                            seg(p3(), p1());
                            break;
                        case 4:
                        case 11:
                            seg(p1(), p2());
                            break;
                        case 5:
                            seg(p3(), p2());
                            seg(p0(), p1());
                            break;
                        case 6:
                        case 9:
                            seg(p0(), p2());
                            break;
                        case 7:
                        case 8:
                            seg(p3(), p2());
                            break;
                        case 10:
                            seg(p0(), p3());
                            seg(p1(), p2());
                            break;
                    }
                };

                for (let i = 0; i < resX; i++) {
                    const x = vp.xMin + i * dx;
                    const base0 = i * stride;
                    const base1 = (i + 1) * stride;
                    for (let j = 0; j < resY; j++) {
                        const y = vp.yMin + j * dy;
                        const v00 = values[base0 + j];
                        const v10 = values[base1 + j];
                        const v11 = values[base1 + j + 1];
                        const v01 = values[base0 + j + 1];

                        if (
                            !Number.isFinite(v00) ||
                            !Number.isFinite(v10) ||
                            !Number.isFinite(v11) ||
                            !Number.isFinite(v01)
                        ) {
                            continue;
                        }

                        let caseIdx = 0;
                        if (v00 > 0) caseIdx |= 1;
                        if (v10 > 0) caseIdx |= 2;
                        if (v11 > 0) caseIdx |= 4;
                        if (v01 > 0) caseIdx |= 8;
                        if (caseIdx === 0 || caseIdx === 15) continue;

                        if (isInteracting) {
                            emitCell(x, y, dx, dy, v00, v10, v11, v01);
                        } else {
                            // 2x2 sub-cell refinement on active cells gives ~2px effective resolution when settled
                            const hdx = 0.5 * dx;
                            const hdy = 0.5 * dy;
                            const xm = x + hdx;
                            const ym = y + hdy;
                            const vb = evalImplicit(xm, y);
                            const vt = evalImplicit(xm, y + dy);
                            const vl = evalImplicit(x, ym);
                            const vr = evalImplicit(x + dx, ym);
                            const vc = evalImplicit(xm, ym);

                            emitCell(x, y, hdx, hdy, v00, vb, vc, vl);
                            emitCell(xm, y, hdx, hdy, vb, v10, vr, vc);
                            emitCell(x, ym, hdx, hdy, vl, vc, vt, v01);
                            emitCell(xm, ym, hdx, hdy, vc, vr, v11, vt);
                        }
                    }
                }
            } else if (entry.evalX) {
                // Explicit curve with safe Y clamping so extreme zoom values never corrupt Canvas path rendering
                const stepPx = (isInteracting ? 3 : 2) * dpr;
                const invYSpan = height / ySpan;
                const clipMin = -height * 2;
                const clipMax = height * 3;

                let hasPrev = false;
                let prevPy = 0;
                let prevY = 0;

                for (let px = 0; px <= width; px += stepPx) {
                    const x = vp.xMin + (px / width) * xSpan;
                    const y = entry.evalX(x);

                    if (Number.isFinite(y)) {
                        const rawPy = height - (y - vp.yMin) * invYSpan;
                        const clampedPy = Math.max(clipMin, Math.min(clipMax, rawPy));
                        const bothOffTop = rawPy < clipMin && prevPy < clipMin;
                        const bothOffBottom = rawPy > clipMax && prevPy > clipMax;

                        if (!hasPrev) {
                            ctx.moveTo(px, clampedPy);
                            hasPrev = true;
                        } else if (bothOffTop || bothOffBottom) {
                            ctx.moveTo(px, clampedPy);
                        } else if (
                            Math.abs(rawPy - prevPy) > height * 1.25 &&
                            prevY * y < 0
                        ) {
                            // Likely vertical asymptote sign flip (e.g., 1/x, tan(x))
                            ctx.moveTo(px, clampedPy);
                        } else {
                            ctx.lineTo(px, clampedPy);
                        }
                        prevPy = rawPy;
                        prevY = y;
                    } else {
                        hasPrev = false;
                    }
                }
            }

            ctx.stroke();
        },
        []
    );

    const drawPinnedMarkers = useCallback(
        (
            ctx: CanvasRenderingContext2D,
            vp: Viewport,
            width: number,
            height: number,
            dpr: number
        ) => {
            const pinned = pinnedPointsRef.current;
            if (pinned.length === 0) return;

            const xSpan = vp.xMax - vp.xMin;
            const ySpan = vp.yMax - vp.yMin;
            if (xSpan <= 0 || ySpan <= 0) return;

            const isDark = themeRef.current === 'dark';
            ctx.save();
            ctx.font = `500 ${11 * dpr}px ui-monospace, SFMono-Regular, Menlo, monospace`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';

            for (const pt of pinned) {
                if (
                    pt.mathX < vp.xMin ||
                    pt.mathX > vp.xMax ||
                    pt.mathY < vp.yMin ||
                    pt.mathY > vp.yMax
                ) {
                    continue;
                }

                const px = ((pt.mathX - vp.xMin) / xSpan) * width;
                const py = height - ((pt.mathY - vp.yMin) / ySpan) * height;

                // Solid color-filled pinned dot with crisp white halo
                ctx.beginPath();
                ctx.arc(px, py, 5.5 * dpr, 0, Math.PI * 2);
                ctx.fillStyle = pt.color;
                ctx.fill();
                ctx.lineWidth = 2 * dpr;
                ctx.strokeStyle = isDark ? '#09090b' : '#ffffff';
                ctx.stroke();

                // Coordinate pill anchored directly to the live curve point
                const text = `(${formatCoord(pt.mathX)}, ${formatCoord(pt.mathY)})`;
                const textW = ctx.measureText(text).width;
                const padX = 7 * dpr;
                const dotGap = 6 * dpr;
                const indicatorR = 3 * dpr;
                const boxW = padX * 2 + indicatorR * 2 + dotGap + textW;
                const boxH = 22 * dpr;
                const radius = 6 * dpr;

                let boxX = px - boxW / 2;
                let boxY = py - boxH - 12 * dpr;
                if (boxX < 6 * dpr) boxX = 6 * dpr;
                if (boxX + boxW > width - 6 * dpr) boxX = width - boxW - 6 * dpr;
                if (boxY < 6 * dpr) boxY = py + 12 * dpr;

                ctx.beginPath();
                ctx.roundRect(boxX, boxY, boxW, boxH, radius);
                ctx.fillStyle = isDark ? 'rgba(24,24,27,0.95)' : 'rgba(255,255,255,0.96)';
                ctx.fill();
                ctx.lineWidth = 1 * dpr;
                ctx.strokeStyle = isDark ? '#27272a' : '#dce3f0';
                ctx.stroke();

                // Tiny colored dot inside pill
                const indX = boxX + padX + indicatorR;
                const indY = boxY + boxH / 2;
                ctx.beginPath();
                ctx.arc(indX, indY, indicatorR, 0, Math.PI * 2);
                ctx.fillStyle = pt.color;
                ctx.fill();

                ctx.fillStyle = isDark ? '#f4f4f5' : '#0a0a0a';
                ctx.fillText(text, indX + indicatorR + dotGap, indY + 0.5 * dpr);
            }

            ctx.restore();
        },
        []
    );

    const drawFeatureDots = useCallback(
        (ctx: CanvasRenderingContext2D, points: GraphFeaturePoint[], dpr: number) => {
            const fill = themeRef.current === 'dark' ? '#18181b' : '#ffffff';
            const pinned = pinnedPointsRef.current;

            for (const fp of points) {
                const isPinned = pinned.some(
                    (p) =>
                        p.type === fp.type &&
                        Math.abs(p.mathX - fp.mathX) < 1e-4 &&
                        Math.abs(p.mathY - fp.mathY) < 1e-4
                );
                if (isPinned) continue; // Drawn solid & elevated by drawPinnedMarkers

                const isIntersection = fp.type === FeaturePointType.INTERSECTION;
                ctx.beginPath();
                ctx.arc(fp.px, fp.py, (isIntersection ? 5 : 4.2) * dpr, 0, Math.PI * 2);
                ctx.fillStyle = fill;
                ctx.fill();
                ctx.lineWidth = 2 * dpr;
                ctx.strokeStyle = fp.color;
                ctx.stroke();
            }
        },
        []
    );

    const renderFrame = useCallback(
        (isInteracting = false) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const width = canvas.width;
            const height = canvas.height;
            if (width <= 0 || height <= 0) return;

            const dpr = window.devicePixelRatio || 1;
            dprRef.current = dpr;
            const vp = activeViewportRef.current;
            if (!isValidViewport(vp)) return;

            drawGrid(ctx, width, height, vp);

            const currentEquations = equationsRef.current;
            const visibleEquations = currentEquations.filter(
                (eq) => eq.visible && eq.expression.trim().length > 0
            );

            let newFeatures: GraphFeaturePoint[] = [];

            if (eigenPlotWasm.isReady()) {
                const activeIds = new Set(currentEquations.map((e) => e.id));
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

                    if (!isInteracting) {
                        eigenPlotWasm.computeFeatures(eq.id, eq.color, wasmVp, newFeatures);
                    }
                }

                if (!isInteracting) {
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
                }
            } else {
                const compiledExplicit: CompiledExplicitFn[] = [];
                for (const eq of visibleEquations) {
                    const entry = getCompiledJs(eq);
                    evaluateFallbackMathJs(
                        ctx,
                        entry,
                        eq.color,
                        width,
                        height,
                        vp,
                        isInteracting
                    );
                    if (!isInteracting && entry.evalX) {
                        compiledExplicit.push({
                            id: eq.id,
                            color: eq.color,
                            evalX: entry.evalX,
                        });
                    }
                }

                if (!isInteracting && compiledExplicit.length > 0) {
                    newFeatures = computeJsFeaturePoints(compiledExplicit, vp, width, height);
                }
            }

            if (!isInteracting) {
                featurePointsRef.current = newFeatures;
                drawFeatureDots(ctx, newFeatures, dpr);
            }

            // Always draw pinned markers & coordinate pills synced 1:1 with the live viewport
            drawPinnedMarkers(ctx, vp, width, height, dpr);
        },
        [drawGrid, evaluateFallbackMathJs, drawFeatureDots, drawPinnedMarkers, getCompiledJs]
    );

    const scheduleRender = useCallback(
        (isInteracting = false) => {
            if (rafIdRef.current !== null) return;
            rafIdRef.current = requestAnimationFrame(() => {
                rafIdRef.current = null;
                renderFrame(isInteracting);
            });
        },
        [renderFrame]
    );

    const handleResize = useCallback(() => {
        if (!canvasRef.current || !containerRef.current) return;
        const { width, height } = containerRef.current.getBoundingClientRect();
        if (width <= 0 || height <= 0) return;
        const dpr = window.devicePixelRatio || 1;
        dprRef.current = dpr;
        const pxW = Math.round(width * dpr);
        const pxH = Math.round(height * dpr);
        canvasRef.current.width = pxW;
        canvasRef.current.height = pxH;
        canvasRef.current.style.width = `${width}px`;
        canvasRef.current.style.height = `${height}px`;
        // Lock 1:1 square aspect ratio so curves never stretch on widescreen or resize
        const matched = matchCanvasAspect(activeViewportRef.current, pxW, pxH);
        activeViewportRef.current = matched;
        renderFrame(false);
    }, [renderFrame]);

    useEffect(() => {
        pinnedPointsRef.current = pinnedPoints;
        renderFrame(false);
    }, [pinnedPoints, renderFrame]);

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
        renderFrame(false);
    }, [equations, viewport, theme, wasmReady, renderFrame]);

    // Native non-passive wheel listener: smooth exponential zoom + debounced React state commit (0 jank / 0 snapping)
    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const handleNativeWheel = (e: WheelEvent) => {
            e.preventDefault();
            if (!canvasRef.current) return;

            const rect = canvasRef.current.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;

            // Smooth proportional zoom factor for both trackpad pinch/scroll and discrete mouse wheels
            const clampedDelta = Math.max(-140, Math.min(140, e.deltaY));
            const factor = Math.exp(clampedDelta * 0.0018);

            const vp = activeViewportRef.current;
            const currentWidth = vp.xMax - vp.xMin;
            const currentHeight = vp.yMax - vp.yMin;
            const projectedWidth = currentWidth * factor;
            const projectedHeight = currentHeight * factor;

            if (
                projectedWidth < 1e-9 ||
                projectedWidth > 1e9 ||
                projectedHeight < 1e-9 ||
                projectedHeight > 1e9
            ) {
                return;
            }

            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;
            const cx = vp.xMin + (mouseX / rect.width) * currentWidth;
            const cy = vp.yMin + ((rect.height - mouseY) / rect.height) * currentHeight;

            activeViewportRef.current = {
                xMin: cx - (cx - vp.xMin) * factor,
                xMax: cx + (vp.xMax - cx) * factor,
                yMin: cy - (cy - vp.yMin) * factor,
                yMax: cy + (vp.yMax - cy) * factor,
            };

            isWheelZoomingRef.current = true;
            setHoveredFeature(null);
            scheduleRender(true);

            if (wheelSettleTimerRef.current) {
                clearTimeout(wheelSettleTimerRef.current);
            }
            wheelSettleTimerRef.current = setTimeout(() => {
                isWheelZoomingRef.current = false;
                wheelSettleTimerRef.current = null;
                renderFrame(false);
                setViewport(activeViewportRef.current);
            }, 140);
        };

        container.addEventListener('wheel', handleNativeWheel, { passive: false });
        return () => {
            container.removeEventListener('wheel', handleNativeWheel);
            if (wheelSettleTimerRef.current) {
                clearTimeout(wheelSettleTimerRef.current);
            }
            if (rafIdRef.current !== null) {
                cancelAnimationFrame(rafIdRef.current);
            }
        };
    }, [scheduleRender, renderFrame, setViewport]);

    const findNearestFeature = (
        clientX: number,
        clientY: number,
        radiusMultiplier = 1
    ): GraphFeaturePoint | null => {
        if (!canvasRef.current) return null;
        const rect = canvasRef.current.getBoundingClientRect();
        const dpr = dprRef.current;
        const mousePx = (clientX - rect.left) * dpr;
        const mousePy = (clientY - rect.top) * dpr;
        const hitRadius = 11 * radiusMultiplier * dpr;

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
        isDraggingRef.current = true;
        didDragRef.current = false;
        lastMousePosRef.current = { x: e.clientX, y: e.clientY };
        setHoveredFeature(null);
    };

    const onMouseMove = (e: React.MouseEvent) => {
        if (!canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();

        if (!isDraggingRef.current) {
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

        const dxPx = e.clientX - lastMousePosRef.current.x;
        const dyPx = e.clientY - lastMousePosRef.current.y;
        if (Math.abs(dxPx) > 2 || Math.abs(dyPx) > 2) {
            didDragRef.current = true;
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

        lastMousePosRef.current = { x: e.clientX, y: e.clientY };
        scheduleRender(true);
    };

    const togglePinnedFeature = useCallback((clicked: GraphFeaturePoint) => {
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
    }, []);

    const onMouseUp = (e: React.MouseEvent) => {
        if (isDraggingRef.current) {
            isDraggingRef.current = false;
            if (didDragRef.current) {
                renderFrame(false);
                setViewport(activeViewportRef.current);
            } else {
                const clicked = findNearestFeature(e.clientX, e.clientY);
                if (clicked) {
                    togglePinnedFeature(clicked);
                }
            }
        }
    };

    const onTouchStart = (e: React.TouchEvent) => {
        setHoveredFeature(null);
        if (e.touches.length === 1) {
            const t = e.touches[0];
            touchStateRef.current = {
                mode: 'pan',
                didMove: false,
                lastX: t.clientX,
                lastY: t.clientY,
                lastDist: 0,
            };
            isDraggingRef.current = true;
        } else if (e.touches.length === 2) {
            const [t1, t2] = [e.touches[0], e.touches[1]];
            touchStateRef.current = {
                mode: 'pinch',
                didMove: true,
                lastX: 0.5 * (t1.clientX + t2.clientX),
                lastY: 0.5 * (t1.clientY + t2.clientY),
                lastDist: Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY),
            };
            isWheelZoomingRef.current = true;
        }
    };

    const onTouchMove = (e: React.TouchEvent) => {
        if (!canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const st = touchStateRef.current;
        if (st.mode === 'pan' && e.touches.length === 1) {
            const t = e.touches[0];
            const dxPx = t.clientX - st.lastX;
            const dyPx = t.clientY - st.lastY;
            if (Math.abs(dxPx) > 3 || Math.abs(dyPx) > 3) st.didMove = true;

            const vp = activeViewportRef.current;
            const dxMath = dxPx * ((vp.xMax - vp.xMin) / rect.width);
            const dyMath = -dyPx * ((vp.yMax - vp.yMin) / rect.height);

            activeViewportRef.current = {
                xMin: vp.xMin - dxMath,
                xMax: vp.xMax - dxMath,
                yMin: vp.yMin - dyMath,
                yMax: vp.yMax - dyMath,
            };
            st.lastX = t.clientX;
            st.lastY = t.clientY;
            scheduleRender(true);
        } else if (e.touches.length === 2) {
            const [t1, t2] = [e.touches[0], e.touches[1]];
            const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
            const midX = 0.5 * (t1.clientX + t2.clientX);
            const midY = 0.5 * (t1.clientY + t2.clientY);

            if (st.mode === 'pinch' && st.lastDist > 0 && dist > 0) {
                const factor = st.lastDist / dist;
                const vp = activeViewportRef.current;
                const currentWidth = vp.xMax - vp.xMin;
                const currentHeight = vp.yMax - vp.yMin;
                const projectedWidth = currentWidth * factor;
                const projectedHeight = currentHeight * factor;

                if (
                    projectedWidth >= 1e-9 &&
                    projectedWidth <= 1e9 &&
                    projectedHeight >= 1e-9 &&
                    projectedHeight <= 1e9
                ) {
                    const cx = vp.xMin + ((midX - rect.left) / rect.width) * currentWidth;
                    const cy = vp.yMin + ((rect.height - (midY - rect.top)) / rect.height) * currentHeight;
                    activeViewportRef.current = {
                        xMin: cx - (cx - vp.xMin) * factor,
                        xMax: cx + (vp.xMax - cx) * factor,
                        yMin: cy - (cy - vp.yMin) * factor,
                        yMax: cy + (vp.yMax - cy) * factor,
                    };
                    scheduleRender(true);
                }
            }
            touchStateRef.current = {
                mode: 'pinch',
                didMove: true,
                lastX: midX,
                lastY: midY,
                lastDist: dist,
            };
        }
    };

    const onTouchEnd = (e: React.TouchEvent) => {
        if (e.touches.length === 0) {
            const st = touchStateRef.current;
            isDraggingRef.current = false;
            isWheelZoomingRef.current = false;
            if (st.mode === 'pan' && !st.didMove) {
                const tapped = findNearestFeature(st.lastX, st.lastY, 1.8);
                if (tapped) togglePinnedFeature(tapped);
            } else if (st.didMove) {
                renderFrame(false);
                setViewport(activeViewportRef.current);
            }
            touchStateRef.current = { mode: 'none', didMove: false, lastX: 0, lastY: 0, lastDist: 0 };
        }
    };

    return (
        <div
            ref={containerRef}
            className={`relative h-full w-full touch-none select-none ${
                isHoveringPoint ? 'cursor-pointer' : 'cursor-move'
            }`}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEnd}
            onMouseLeave={() => {
                if (isDraggingRef.current && didDragRef.current) {
                    isDraggingRef.current = false;
                    renderFrame(false);
                    setViewport(activeViewportRef.current);
                } else {
                    isDraggingRef.current = false;
                }
                setHoveredFeature(null);
                setIsHoveringPoint(false);
            }}
        >
            <canvas ref={canvasRef} className="block h-full w-full" />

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

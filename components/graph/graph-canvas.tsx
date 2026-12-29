'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
    MAX_SPAN,
    MIN_SPAN,
    useGraph,
    zoomViewport,
    type Equation,
    type Viewport,
} from '@/hooks/use-graph';
import { FeaturePointType, type GraphFeaturePoint } from '@/lib/feature-points';
import { graphEngine } from '@/lib/graph-engine';
import { drawGrid, fitAspect, isValidViewport, strokeSegments } from '@/lib/graph-renderer';

const FEATURE_LABELS: Record<FeaturePointType, string> = {
    [FeaturePointType.ROOT]: 'Crosses x-axis',
    [FeaturePointType.EXTREMUM]: 'Peak or valley',
    [FeaturePointType.Y_INTERCEPT]: 'Crosses y-axis',
    [FeaturePointType.INTERSECTION]: 'Intersection',
};

/** A frame that takes longer than this while moving makes the next one use coarser sampling. */
const FRAME_BUDGET_MS = 11;
const MAX_COARSENESS = 3;
const SETTLE_MS = 120;

interface Probe {
    x: number;
    y: number;
    color: string;
    label: string;
    feature?: GraphFeaturePoint;
}

function formatCoord(n: number, span: number): string {
    // Enough digits to tell neighbouring pixels apart, whatever the zoom level
    const decimals = Math.max(2, Math.min(12, 3 - Math.floor(Math.log10(span))));
    if (Math.abs(n) >= 1e7) return n.toPrecision(6);
    const text = Number(n.toFixed(decimals)).toString();
    return (text === '-0' ? '0' : text).replace('-', '−');
}

const sameFeature = (a: GraphFeaturePoint, b: GraphFeaturePoint, span: number) =>
    a.type === b.type &&
    a.source === b.source &&
    Math.hypot(a.mathX - b.mathX, a.mathY - b.mathY) < span * 1e-3;

export function GraphCanvas() {
    const { equations, params, viewport, viewportRef, setViewport } = useGraph();
    const engineVersion = useSyncExternalStore(
        graphEngine.subscribe,
        graphEngine.getVersion,
        () => 0
    );

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const equationsRef = useRef<Equation[]>(equations);
    const paramsRef = useRef(params);
    const featuresRef = useRef<GraphFeaturePoint[]>([]);
    const pinnedRef = useRef<GraphFeaturePoint[]>([]);
    const probeRef = useRef<Probe | null>(null);
    /** Dots, pins and the hover point live on their own layer, so hovering never redraws curves. */
    const overlayRef = useRef<HTMLCanvasElement>(null);
    /** What the curve layer was last drawn from; null while moving. */
    const drawnRef = useRef<unknown[] | null>(null);

    const movingRef = useRef(false);
    const coarsenessRef = useRef(1);
    const frameRef = useRef<number | null>(null);
    const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const animationRef = useRef<number | null>(null);
    const committedRef = useRef<Viewport | null>(null);

    const [probe, setProbeState] = useState<Probe | null>(null);
    const [probePosition, setProbePosition] = useState({ left: 0, top: 0, below: false });
    const [pinned, setPinned] = useState<GraphFeaturePoint[]>([]);
    const [announcement, setAnnouncement] = useState('');

    const draw = useCallback(() => {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        const overlay = overlayRef.current?.getContext('2d');
        const vp = viewportRef.current;
        if (!canvas || !ctx || !overlay || canvas.width === 0 || !isValidViewport(vp)) return;
        const started = performance.now();
        const { width, height } = canvas;
        const dpr = width / Math.max(1, canvas.clientWidth);
        const moving = movingRef.current;
        const coarseness = moving ? coarsenessRef.current : 1;

        const inputs = [
            vp, equationsRef.current, paramsRef.current, graphEngine.getVersion(), width, height,
        ];
        const drawn = drawnRef.current;
        const unchanged = !moving && drawn !== null && inputs.every((v, i) => v === drawn[i]);
        drawnRef.current = moving ? null : inputs;
        if (!unchanged) drawGrid(ctx, width, height, vp, { dpr });
        graphEngine.setParams(paramsRef.current);
        const visible = equationsRef.current.filter((e) => e.visible && e.expression.trim());
        for (const eq of unchanged ? [] : visible) {
            const kind = graphEngine.kind(eq.expression);
            const isField = kind === 'vector' || kind === 'slope';
            // Arrow spacing is a CSS size; curves are sampled per device pixel
            const scale = isField ? dpr : coarseness;
            const segments = graphEngine.sample(eq.expression, {
                ...vp,
                widthPx: width / scale,
                heightPx: height / scale,
            });
            if (segments) {
                strokeSegments(ctx, segments, eq.color, (isField ? 1.4 : 2.4) * dpr, scale);
            }
        }

        if (!moving && !unchanged) {
            featuresRef.current = graphEngine.features(visible, {
                ...vp,
                widthPx: width,
                heightPx: height,
            });
        }
        // While moving, the last known points are re-projected so they do not flicker
        const toX = (x: number) => ((x - vp.xMin) / (vp.xMax - vp.xMin)) * width;
        const toY = (y: number) => height - ((y - vp.yMin) / (vp.yMax - vp.yMin)) * height;
        const span = vp.xMax - vp.xMin;
        const features = featuresRef.current;
        overlay.clearRect(0, 0, width, height);
        // Dozens of dots hide the curve, so a crowded view shows them only on hover
        if (features.length <= 60) {
            overlay.lineWidth = 1.75 * dpr;
            for (const f of features) {
                overlay.beginPath();
                overlay.arc(toX(f.mathX), toY(f.mathY), 3.6 * dpr, 0, 2 * Math.PI);
                overlay.fillStyle = '#ffffff';
                overlay.fill();
                overlay.strokeStyle = f.color;
                overlay.stroke();
            }
        }

        const marks = pinnedRef.current.map((f) => ({ ...f, label: true }));
        const p = probeRef.current;
        if (p) {
            marks.push({
                mathX: p.x, mathY: p.y, color: p.color, label: false,
                type: FeaturePointType.ROOT, source: '',
            });
        }
        overlay.font = `600 ${12 * dpr}px ui-sans-serif, system-ui, sans-serif`;
        overlay.textAlign = 'left';
        overlay.textBaseline = 'middle';
        for (const m of marks) {
            const x = toX(m.mathX);
            const y = toY(m.mathY);
            if (x < 0 || x > width || y < 0 || y > height) continue;
            overlay.beginPath();
            overlay.arc(x, y, 5.5 * dpr, 0, 2 * Math.PI);
            overlay.fillStyle = m.color;
            overlay.fill();
            overlay.lineWidth = 2 * dpr;
            overlay.strokeStyle = '#ffffff';
            overlay.stroke();
            if (!m.label) continue;
            const text = `(${formatCoord(m.mathX, span)}, ${formatCoord(m.mathY, span)})`;
            const boxW = overlay.measureText(text).width + 16 * dpr;
            const boxH = 24 * dpr;
            const edge = 6 * dpr;
            const boxX = Math.max(edge, Math.min(width - boxW - edge, x - boxW / 2));
            const boxY = y - boxH - 12 * dpr < edge ? y + 12 * dpr : y - boxH - 12 * dpr;
            overlay.beginPath();
            overlay.roundRect(boxX, boxY, boxW, boxH, 6 * dpr);
            overlay.fillStyle = '#ffffff';
            overlay.fill();
            overlay.lineWidth = dpr;
            overlay.strokeStyle = '#c3cad8';
            overlay.stroke();
            overlay.fillStyle = '#0a0a0a';
            overlay.fillText(text, boxX + 8 * dpr, boxY + boxH / 2);
        }

        if (moving) {
            const cost = performance.now() - started;
            if (cost > FRAME_BUDGET_MS && coarsenessRef.current < MAX_COARSENESS) coarsenessRef.current++;
            else if (cost < FRAME_BUDGET_MS / 4 && coarsenessRef.current > 1) coarsenessRef.current--;
        }
    }, [viewportRef]);

    /** At most one draw per screen refresh, however many events arrive in between. */
    const requestDraw = useCallback(() => {
        frameRef.current ??= requestAnimationFrame(() => {
            frameRef.current = null;
            draw();
        });
    }, [draw]);

    const setProbe = useCallback(
        (next: Probe | null) => {
            const canvas = canvasRef.current;
            if (!next && !probeRef.current) return;
            probeRef.current = next;
            setProbeState(next);
            if (next && canvas) {
                const vp = viewportRef.current;
                const left = ((next.x - vp.xMin) / (vp.xMax - vp.xMin)) * canvas.clientWidth;
                const top = canvas.clientHeight * (1 - (next.y - vp.yMin) / (vp.yMax - vp.yMin));
                setProbePosition({
                    left: Math.max(70, Math.min(canvas.clientWidth - 70, left)),
                    top,
                    below: top < 64,
                });
            }
            requestDraw();
        },
        [requestDraw, viewportRef]
    );

    // ---- moving the view

    const commit = useCallback(() => {
        movingRef.current = false;
        coarsenessRef.current = 1;
        committedRef.current = viewportRef.current;
        setViewport(viewportRef.current);
        requestDraw();
    }, [requestDraw, setViewport, viewportRef]);

    const move = useCallback(
        (next: Viewport, settle: boolean) => {
            const w = next.xMax - next.xMin;
            const h = next.yMax - next.yMin;
            if (!isValidViewport(next) || Math.min(w, h) < MIN_SPAN * 0.99 || Math.max(w, h) > MAX_SPAN * 1.01) {
                return;
            }
            if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
            animationRef.current = null;
            viewportRef.current = next;
            movingRef.current = true;
            setProbe(null);
            requestDraw();
            if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
            settleTimerRef.current = settle ? setTimeout(commit, SETTLE_MS) : null;
        },
        [commit, requestDraw, setProbe, viewportRef]
    );

    // Zoom buttons, presets and restored projects change `viewport` from outside: glide there
    useEffect(() => {
        const canvas = canvasRef.current;
        if (viewport === committedRef.current || !canvas) return;
        const target = fitAspect(viewport, canvas.width, canvas.height);
        const from = committedRef.current;
        committedRef.current = viewport;
        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!from || calm || !isValidViewport(target)) {
            viewportRef.current = target;
            requestDraw();
            return;
        }
        const origin = fitAspect(from, canvas.width, canvas.height);
        const t0 = performance.now();
        const ratio = (target.xMax - target.xMin) / (origin.xMax - origin.xMin);
        movingRef.current = true;
        const step = (now: number) => {
            const t = Math.min(1, Math.max(0, now - t0) / 180);
            const ease = 1 - Math.pow(1 - t, 3);
            // Geometric in scale, so zooming feels equally fast at every level
            const k = Math.abs(ratio - 1) < 1e-9 ? ease : (Math.pow(ratio, ease) - 1) / (ratio - 1);
            const mix = (a: number, b: number) => a + (b - a) * k;
            viewportRef.current =
                t === 1
                    ? target
                    : {
                          xMin: mix(origin.xMin, target.xMin),
                          xMax: mix(origin.xMax, target.xMax),
                          yMin: mix(origin.yMin, target.yMin),
                          yMax: mix(origin.yMax, target.yMax),
                      };
            movingRef.current = t < 1;
            draw();
            animationRef.current = t < 1 ? requestAnimationFrame(step) : null;
        };
        animationRef.current = requestAnimationFrame(step);
    }, [viewport, draw, requestDraw, viewportRef]);

    useEffect(() => {
        equationsRef.current = equations;
        paramsRef.current = params;
        // A pinned point belongs to its curves; drop it when one is edited, hidden or removed
        const alive = new Set(equations.filter((e) => e.visible).map((e) => e.expression));
        setPinned((list) => {
            const kept = list.filter((f) => f.source.split('\n').every((s) => alive.has(s)));
            return kept.length === list.length ? list : kept;
        });
        requestDraw();
    }, [equations, params, engineVersion, requestDraw]);

    useEffect(() => {
        pinnedRef.current = pinned;
        requestDraw();
    }, [pinned, requestDraw]);

    useEffect(() => {
        const container = containerRef.current;
        const canvas = canvasRef.current;
        if (!container || !canvas) return;
        const resize = () => {
            const dpr = Math.min(3, window.devicePixelRatio || 1);
            const w = Math.round(container.clientWidth * dpr);
            const h = Math.round(container.clientHeight * dpr);
            if (w === 0 || h === 0 || (w === canvas.width && h === canvas.height)) return;
            for (const layer of [canvas, overlayRef.current]) {
                if (!layer) continue;
                layer.width = w;
                layer.height = h;
            }
            drawnRef.current = null;
            viewportRef.current = fitAspect(viewportRef.current, w, h);
            setProbe(null);
            draw(); // same frame as the resize, so the canvas never flashes blank
        };
        resize();
        const observer = new ResizeObserver(resize);
        observer.observe(container);
        return () => observer.disconnect();
    }, [draw, setProbe, viewportRef]);

    useEffect(
        () => () => {
            if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
            frameRef.current = null;
            if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
            if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
        },
        []
    );

    // Wheel needs a non-passive listener to stop the page from scrolling or zooming
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            const rect = canvas.getBoundingClientRect();
            const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1; // Firefox sends lines
            // Trackpad pinches arrive as ctrl+wheel with much smaller deltas
            const delta = Math.max(-140, Math.min(140, e.deltaY * unit * (e.ctrlKey ? 5 : 1)));
            const vp = viewportRef.current;
            const cx = vp.xMin + ((e.clientX - rect.left) / rect.width) * (vp.xMax - vp.xMin);
            const cy = vp.yMax - ((e.clientY - rect.top) / rect.height) * (vp.yMax - vp.yMin);
            move(zoomViewport(vp, Math.exp(delta * 0.0018), cx, cy), true);
        };
        canvas.addEventListener('wheel', onWheel, { passive: false });
        return () => canvas.removeEventListener('wheel', onWheel);
    }, [move, viewportRef]);

    // ---- reading values off the graph

    /** The nearest point of interest, otherwise the nearest spot on a curve. */
    const probeAt = useCallback(
        (clientX: number, clientY: number, radius: number): Probe | null => {
            const canvas = canvasRef.current;
            if (!canvas) return null;
            const rect = canvas.getBoundingClientRect();
            const vp = viewportRef.current;
            const px = clientX - rect.left;
            const py = clientY - rect.top;
            const toX = (x: number) => ((x - vp.xMin) / (vp.xMax - vp.xMin)) * rect.width;
            const toY = (y: number) => rect.height * (1 - (y - vp.yMin) / (vp.yMax - vp.yMin));

            let best: Probe | null = null;
            let bestDistance = radius;
            for (const f of featuresRef.current) {
                const d = Math.hypot(toX(f.mathX) - px, toY(f.mathY) - py);
                if (d < bestDistance) {
                    bestDistance = d;
                    best = { x: f.mathX, y: f.mathY, color: f.color, label: FEATURE_LABELS[f.type], feature: f };
                }
            }
            if (best) return best;

            const perPx = (vp.xMax - vp.xMin) / rect.width;
            const x = vp.xMin + px * perPx;
            for (const eq of equationsRef.current) {
                if (!eq.visible || graphEngine.kind(eq.expression) !== 'explicit') continue;
                const y = graphEngine.evaluate(eq.expression, x);
                const slope = (graphEngine.evaluate(eq.expression, x + perPx) - y) / perPx;
                // Distance to the tangent line, so steep curves are as easy to catch as flat ones
                const d = Math.abs(toY(y) - py) / Math.hypot(1, slope || 0);
                if (d < bestDistance) {
                    bestDistance = d;
                    best = { x, y, color: eq.color, label: eq.expression };
                }
            }
            return best;
        },
        [viewportRef]
    );

    const togglePin = useCallback(
        (f: GraphFeaturePoint) => {
            const span = viewportRef.current.xMax - viewportRef.current.xMin;
            setPinned((list) => {
                const rest = list.filter((p) => !sameFeature(p, f, span));
                return rest.length < list.length ? rest : [...list, f];
            });
        },
        [viewportRef]
    );

    // ---- pointer input: mouse, touch and pen share one path

    const pointers = useRef(new Map<number, { x: number; y: number }>());
    const gesture = useRef({ moved: false, startX: 0, startY: 0 });

    const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        try {
            e.currentTarget.setPointerCapture(e.pointerId); // keep dragging outside the canvas
        } catch {
            // The pointer is already gone
        }
        if (pointers.current.size === 0) {
            gesture.current = { moved: false, startX: e.clientX, startY: e.clientY };
        }
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };

    const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const last = pointers.current.get(e.pointerId);
        if (!last) {
            if (e.pointerType === 'mouse') setProbe(probeAt(e.clientX, e.clientY, 14));
            return;
        }
        const g = gesture.current;
        const slop = e.pointerType === 'mouse' ? 3 : 8;
        if (!g.moved && pointers.current.size === 1) {
            if (Math.hypot(e.clientX - g.startX, e.clientY - g.startY) < slop) return;
        }
        g.moved = true;

        const rect = e.currentTarget.getBoundingClientRect();
        const before = [...pointers.current.values()];
        const next = { x: e.clientX, y: e.clientY };
        pointers.current.set(e.pointerId, next);
        const after = [...pointers.current.values()];
        const middle = (p: { x: number; y: number }[]) => ({
            x: p.reduce((s, q) => s + q.x, 0) / p.length,
            y: p.reduce((s, q) => s + q.y, 0) / p.length,
        });
        const a = middle(before);
        const b = middle(after);
        const vp = viewportRef.current;
        const dx = ((b.x - a.x) / rect.width) * (vp.xMax - vp.xMin);
        const dy = ((b.y - a.y) / rect.height) * (vp.yMax - vp.yMin);
        let target: Viewport = {
            xMin: vp.xMin - dx,
            xMax: vp.xMax - dx,
            yMin: vp.yMin + dy,
            yMax: vp.yMax + dy,
        };
        if (after.length === 2) {
            const spread = (p: { x: number; y: number }[]) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
            const factor = spread(before) / Math.max(1, spread(after));
            const cx = target.xMin + ((b.x - rect.left) / rect.width) * (target.xMax - target.xMin);
            const cy = target.yMax - ((b.y - rect.top) / rect.height) * (target.yMax - target.yMin);
            target = zoomViewport(target, factor, cx, cy);
        }
        move(target, false);
    };

    const onPointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!pointers.current.delete(e.pointerId) || pointers.current.size > 0) return;
        if (gesture.current.moved) {
            commit();
        } else if (e.type === 'pointerup') {
            const hit = probeAt(e.clientX, e.clientY, e.pointerType === 'mouse' ? 14 : 28);
            if (hit?.feature) togglePin(hit.feature);
            setProbe(e.pointerType === 'mouse' || !hit?.feature ? hit : null);
        }
    };

    const describe = useCallback(
        (p: Probe) => {
            const span = viewportRef.current.xMax - viewportRef.current.xMin;
            return `${p.label}: x ${formatCoord(p.x, span)}, y ${formatCoord(p.y, span)}`;
        },
        [viewportRef]
    );

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const vp = viewportRef.current;
        const stepX = (vp.xMax - vp.xMin) * (e.shiftKey ? 0.25 : 0.06);
        const stepY = (vp.yMax - vp.yMin) * (e.shiftKey ? 0.25 : 0.06);
        const shift = (dx: number, dy: number) =>
            move({ xMin: vp.xMin + dx, xMax: vp.xMax + dx, yMin: vp.yMin + dy, yMax: vp.yMax + dy }, true);
        const zoomBy = (f: number) =>
            move(zoomViewport(vp, f, (vp.xMin + vp.xMax) / 2, (vp.yMin + vp.yMax) / 2), true);
        switch (e.key) {
            case 'ArrowLeft': shift(-stepX, 0); break;
            case 'ArrowRight': shift(stepX, 0); break;
            case 'ArrowUp': shift(0, stepY); break;
            case 'ArrowDown': shift(0, -stepY); break;
            case '+': case '=': zoomBy(0.8); break;
            case '-': case '_': zoomBy(1.25); break;
            case '0': setViewport({ xMin: -10, xMax: 10, yMin: -10, yMax: 10 }); break;
            case 'n': case 'N': case 'p': case 'P': {
                // Step through roots, peaks and crossings without a pointer
                const list = [...featuresRef.current].sort((a, b) => a.mathX - b.mathX || a.mathY - b.mathY);
                if (list.length === 0) {
                    setAnnouncement('No points of interest in view');
                    break;
                }
                const current = probeRef.current?.feature;
                const span = vp.xMax - vp.xMin;
                const at = current ? list.findIndex((f) => sameFeature(f, current, span)) : -1;
                const forward = e.key.toLowerCase() === 'n';
                const index = forward ? (at + 1) % list.length : (at <= 0 ? list.length : at) - 1;
                const f = list[index];
                const next = { x: f.mathX, y: f.mathY, color: f.color, label: FEATURE_LABELS[f.type], feature: f };
                setProbe(next);
                setAnnouncement(`${index + 1} of ${list.length}. ${describe(next)}`);
                break;
            }
            case 'Enter': case ' ':
                if (!probeRef.current?.feature) return;
                togglePin(probeRef.current.feature);
                setAnnouncement('Pin toggled');
                break;
            case 'Escape':
                if (!probeRef.current && pinnedRef.current.length === 0) return;
                setProbe(null);
                setPinned([]);
                e.stopPropagation();
                return;
            default:
                return;
        }
        e.preventDefault();
    };

    const summary = useMemo(() => {
        const shown = equations.filter((e) => e.visible && e.expression.trim());
        return shown.length > 0
            ? `Graph of ${shown.map((e) => e.expression).join('; ')}`
            : 'Empty graph';
    }, [equations]);
    const span = viewport.xMax - viewport.xMin;

    return (
        <div ref={containerRef} className="relative h-full w-full select-none overflow-hidden">
            <canvas
                ref={canvasRef}
                tabIndex={0}
                role="application"
                aria-roledescription="interactive graph"
                aria-label={summary}
                aria-describedby="graph-keys"
                className={`absolute inset-0 block h-full w-full touch-none outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b588c] ${
                    probe?.feature ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
                }`}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                onPointerLeave={() => pointers.current.size === 0 && setProbe(null)}
                onKeyDown={onKeyDown}
                onBlur={() => setProbe(null)}
            />
            <canvas
                ref={overlayRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 block h-full w-full"
            />
            <p id="graph-keys" className="sr-only">
                Arrow keys move the view, plus and minus zoom, 0 resets. N and P step through points
                of interest, Enter pins one, Escape clears.
            </p>
            <p className="sr-only" aria-live="polite">{announcement}</p>

            {probe && (
                <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute z-20 max-w-60 -translate-x-1/2 rounded-md border border-[#c3cad8] bg-white px-2.5 py-1.5 text-xs shadow-md ${
                        probePosition.below ? '' : '-translate-y-full'
                    }`}
                    style={{
                        left: probePosition.left,
                        top: probePosition.top + (probePosition.below ? 12 : -12),
                    }}
                >
                    <div className="font-semibold tabular-nums text-[#0a0a0a]">
                        ({formatCoord(probe.x, span)}, {formatCoord(probe.y, span)})
                    </div>
                    <div className="truncate text-[#4b5563]">{probe.label}</div>
                </div>
            )}
        </div>
    );
}

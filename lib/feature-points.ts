import type { Viewport } from '@/hooks/use-graph';
import { INTERSECTION_COLOR } from '@/lib/graph-colors';

export enum FeaturePointType {
    ROOT = 0,
    EXTREMUM = 1,
    Y_INTERCEPT = 2,
    INTERSECTION = 3,
}

export interface GraphFeaturePoint {
    mathX: number;
    mathY: number;
    type: FeaturePointType;
    color: string;
    /** Expressions the point belongs to, so a pinned point can follow edits. */
    source: string;
}

export interface CompiledExplicitFn {
    id: string;
    color: string;
    evalX: (x: number) => number;
}

function bisectRoot(
    fn: (x: number) => number,
    a: number,
    b: number,
    fa: number,
    fb: number,
    tol: number
): number | null {
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
    if (Math.abs(fa) < 1e-12) return a;
    if (Math.abs(fb) < 1e-12) return b;
    if (fa * fb > 0) return null;

    let lo = a;
    let hi = b;
    let flo = fa;

    for (let iter = 0; iter < 42; iter++) {
        const mid = 0.5 * (lo + hi);
        const fmid = fn(mid);
        if (!Number.isFinite(fmid)) return null;
        if (Math.abs(fmid) < 1e-12 || Math.abs(hi - lo) < tol) {
            return mid;
        }
        if (flo * fmid <= 0) {
            hi = mid;
        } else {
            lo = mid;
            flo = fmid;
        }
    }
    return 0.5 * (lo + hi);
}

function pushUniquePoint(
    out: GraphFeaturePoint[],
    source: string,
    mathX: number,
    mathY: number,
    type: FeaturePointType,
    color: string,
    dedupTol: number
) {
    for (const existing of out) {
        if (
            existing.type === type &&
            Math.abs(existing.mathX - mathX) < dedupTol &&
            Math.abs(existing.mathY - mathY) < dedupTol
        ) {
            return;
        }
    }
    out.push({
        source,
        mathX: Math.abs(mathX) < 1e-9 ? 0 : mathX,
        mathY: Math.abs(mathY) < 1e-9 ? 0 : mathY,
        type,
        color,
    });
}

export function computeJsFeaturePoints(
    curves: CompiledExplicitFn[],
    vp: Viewport
): GraphFeaturePoint[] {
    const out: GraphFeaturePoint[] = [];
    const xSpan = vp.xMax - vp.xMin;
    const ySpan = vp.yMax - vp.yMin;
    if (xSpan <= 0 || ySpan <= 0) return out;


    const samples = 240;
    const dx = xSpan / samples;
    const tol = dx * 1e-6;
    const dedupTol = xSpan * 1e-3;
    const poleThreshold = ySpan * 2.5;

    for (const curve of curves) {
        // 1. Y-Axis Intercept (x = 0)
        if (vp.xMin <= 0 && vp.xMax >= 0) {
            const y0 = curve.evalX(0);
            if (Number.isFinite(y0) && y0 >= vp.yMin && y0 <= vp.yMax) {
                pushUniquePoint(
                    out,
                    curve.id,
                    0,
                    y0,
                    FeaturePointType.Y_INTERCEPT,
                    curve.color,
                    dedupTol
                );
            }
        }

        // 2. X-Axis Intercepts (Roots) & Local Extrema
        let prevX = vp.xMin;
        let prevY = curve.evalX(prevX);
        const h = dx * 1e-3;
        let prevSlope = Number.isFinite(prevY)
            ? (curve.evalX(prevX + h) - curve.evalX(prevX - h)) / (2 * h)
            : NaN;

        for (let i = 1; i <= samples; i++) {
            const currX = vp.xMin + i * dx;
            const currY = curve.evalX(currX);
            const currSlope = Number.isFinite(currY)
                ? (curve.evalX(currX + h) - curve.evalX(currX - h)) / (2 * h)
                : NaN;

            if (
                Number.isFinite(prevY) &&
                Number.isFinite(currY) &&
                Math.abs(currY - prevY) < poleThreshold
            ) {
                // Root check
                if (prevY * currY <= 0) {
                    const rx = bisectRoot(curve.evalX, prevX, currX, prevY, currY, tol);
                    if (rx !== null) {
                        const ry = curve.evalX(rx);
                        if (Number.isFinite(ry) && Math.abs(ry) < ySpan * 1e-2) {
                            pushUniquePoint(
                                out,
                                curve.id,
                                rx,
                                0,
                                FeaturePointType.ROOT,
                                curve.color,
                                dedupTol
                            );
                        }
                    }
                }

                // Local Extremum check (sign change in derivative)
                if (
                    Number.isFinite(prevSlope) &&
                    Number.isFinite(currSlope) &&
                    prevSlope * currSlope <= 0 &&
                    (Math.abs(prevSlope) > 1e-7 || Math.abs(currSlope) > 1e-7)
                ) {
                    const derivFn = (x: number) => (curve.evalX(x + h) - curve.evalX(x - h)) / (2 * h);
                    const ex = bisectRoot(derivFn, prevX, currX, prevSlope, currSlope, tol);
                    if (ex !== null) {
                        const ey = curve.evalX(ex);
                        if (Number.isFinite(ey) && ey >= vp.yMin && ey <= vp.yMax) {
                            pushUniquePoint(
                                out,
                                curve.id,
                                ex,
                                ey,
                                FeaturePointType.EXTREMUM,
                                curve.color,
                                dedupTol
                            );
                        }
                    }
                }
            }

            prevX = currX;
            prevY = currY;
            prevSlope = currSlope;
        }
    }

    // 3. Pairwise Intersections between any two visible graphs
    for (let a = 0; a < curves.length; a++) {
        for (let b = a + 1; b < curves.length; b++) {
            const cA = curves[a];
            const cB = curves[b];
            const diffFn = (x: number) => cA.evalX(x) - cB.evalX(x);

            let prevX = vp.xMin;
            let prevD = diffFn(prevX);

            for (let i = 1; i <= samples; i++) {
                const currX = vp.xMin + i * dx;
                const currD = diffFn(currX);

                if (
                    Number.isFinite(prevD) &&
                    Number.isFinite(currD) &&
                    Math.abs(currD - prevD) < poleThreshold &&
                    prevD * currD <= 0
                ) {
                    const ix = bisectRoot(diffFn, prevX, currX, prevD, currD, tol);
                    if (ix !== null) {
                        const iyA = cA.evalX(ix);
                        const iyB = cB.evalX(ix);
                        if (
                            Number.isFinite(iyA) &&
                            Number.isFinite(iyB) &&
                            Math.abs(iyA - iyB) < ySpan * 1e-2 &&
                            iyA >= vp.yMin &&
                            iyA <= vp.yMax
                        ) {
                            pushUniquePoint(
                                out,
                                `${cA.id}\n${cB.id}`,
                                ix,
                                iyA,
                                FeaturePointType.INTERSECTION,
                                INTERSECTION_COLOR,
                                dedupTol
                            );
                        }
                    }
                }

                prevX = currX;
                prevD = currD;
            }
        }
    }

    return out;
}

/**
 * Where an explicit curve crosses an implicit one (a line through a circle):
 * walks y = f(x) and looks for sign changes of F(x, f(x)).
 */
export function explicitImplicitIntersections(
    explicit: CompiledExplicitFn,
    implicit: { id: string; evaluate: (x: number, y: number) => number },
    vp: Viewport,
    out: GraphFeaturePoint[]
): void {
    const xSpan = vp.xMax - vp.xMin;
    const samples = 480;
    const dx = xSpan / samples;
    const along = (x: number) => implicit.evaluate(x, explicit.evalX(x));
    let prevX = vp.xMin;
    let prev = along(prevX);
    for (let i = 1; i <= samples; i++) {
        const x = vp.xMin + i * dx;
        const value = along(x);
        if (prev * value <= 0) {
            const root = bisectRoot(along, prevX, x, prev, value, dx * 1e-9);
            const y = root === null ? NaN : explicit.evalX(root);
            const isCrossing =
                root !== null &&
                Math.abs(along(root)) <= 1e-3 * (Math.abs(prev) + Math.abs(value)) + 1e-12;
            if (isCrossing && y >= vp.yMin && y <= vp.yMax) {
                pushUniquePoint(
                    out, `${explicit.id}\n${implicit.id}`, root, y,
                    FeaturePointType.INTERSECTION, INTERSECTION_COLOR, xSpan * 1e-3
                );
            }
        }
        prevX = x;
        prev = value;
    }
}

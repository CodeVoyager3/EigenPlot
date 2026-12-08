import * as math from 'mathjs';
import type { Viewport } from '@/hooks/use-graph';
import { FeaturePointType, type GraphFeaturePoint } from '@/lib/wasm-engine';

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
    px: number,
    py: number,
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
        px,
        py,
        mathX: Math.abs(mathX) < 1e-9 ? 0 : mathX,
        mathY: Math.abs(mathY) < 1e-9 ? 0 : mathY,
        type,
        color,
    });
}

export function compileExplicitForFeatures(
    id: string,
    expression: string,
    color: string
): CompiledExplicitFn | null {
    const trimmed = expression.trim();
    if (!trimmed) return null;

    let rhs = trimmed;
    if (trimmed.includes('=')) {
        const parts = trimmed.split('=');
        if (parts.length !== 2) return null;
        const lhs = parts[0].trim().toLowerCase();
        if (lhs === 'y' || lhs === 'f(x)' || lhs === 'g(x)' || lhs === 'h(x)') {
            rhs = parts[1].trim();
        } else {
            // Implicit or vector field — handled separately
            return null;
        }
    }

    try {
        const code = math.compile(rhs);
        return {
            id,
            color,
            evalX: (x: number) => {
                try {
                    const res = code.evaluate({ x, ln: Math.log, sgn: Math.sign });
                    return typeof res === 'number' && Number.isFinite(res) ? res : NaN;
                } catch {
                    return NaN;
                }
            },
        };
    } catch {
        return null;
    }
}

export function computeJsFeaturePoints(
    curves: CompiledExplicitFn[],
    vp: Viewport,
    widthPx: number,
    heightPx: number
): GraphFeaturePoint[] {
    const out: GraphFeaturePoint[] = [];
    const xSpan = vp.xMax - vp.xMin;
    const ySpan = vp.yMax - vp.yMin;
    if (xSpan <= 0 || ySpan <= 0) return out;

    const toPxX = (x: number) => ((x - vp.xMin) / xSpan) * widthPx;
    const toPxY = (y: number) => heightPx - ((y - vp.yMin) / ySpan) * heightPx;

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
                    toPxX(0),
                    toPxY(y0),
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
                                toPxX(rx),
                                toPxY(0),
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
                                toPxX(ex),
                                toPxY(ey),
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
                                toPxX(ix),
                                toPxY(iyA),
                                ix,
                                iyA,
                                FeaturePointType.INTERSECTION,
                                '#10b981',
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

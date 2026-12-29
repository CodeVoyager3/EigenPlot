/**
 * mathjs evaluator with the same output format as the WASM engine: screen-space
 * line segments [x0, y0, x1, y1, ...]. It is a large dependency, so it is only
 * ever loaded through a dynamic import (see graph-engine.ts): when WebAssembly
 * SIMD is unavailable, or for functions only mathjs knows (min, max, asinh...).
 */
import * as math from 'mathjs';
import type { CurveKind, SampleViewport } from '@/lib/graph-engine';

export type Params = Record<string, number>;

export interface JsCurve {
    kind: CurveKind;
    /** Value at (x, y). Explicit curves ignore y; polar curves take theta as x. */
    evaluate: (x: number, y: number) => number;
    evaluateQ?: (x: number, y: number) => number;
}

const INVALID: JsCurve = { kind: 'invalid', evaluate: () => NaN };

const scope: Record<string, unknown> = {
    x: 0, y: 0, theta: 0, t: 0,
    ln: Math.log, sgn: Math.sign,
    arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
};

export function setJsParams(params: Params): void {
    for (let c = 97; c <= 122; c++) {
        const letter = String.fromCharCode(c);
        if (!'xyte'.includes(letter)) scope[letter] = params[letter] ?? 1;
    }
}

function compileFormula(formula: string): ((x: number, y: number) => number) | null {
    try {
        const code = math.compile(formula);
        const run = (x: number, y: number): number => {
            scope.x = x;
            scope.y = y;
            scope.theta = x;
            scope.t = x;
            const value = code.evaluate(scope);
            return typeof value === 'number' && Number.isFinite(value) ? value : NaN;
        };
        run(1.234, 0.567); // unknown names only fail on evaluation
        return (x, y) => {
            try {
                return run(x, y);
            } catch {
                return NaN;
            }
        };
    } catch {
        return null;
    }
}

function splitVector(expr: string): [string, string] | null {
    const m = /^(?:vec|field)\s*\((.*)\)$/.exec(expr) ?? /^\[(.*)\]$/.exec(expr);
    if (!m) return null;
    let depth = 0;
    let comma = -1;
    for (let i = 0; i < m[1].length; i++) {
        const ch = m[1][i];
        if ('([{'.includes(ch)) depth++;
        else if (')]}'.includes(ch)) depth--;
        else if (ch === ',' && depth === 0) {
            if (comma !== -1) return null;
            comma = i;
        }
    }
    return comma > 0 ? [m[1].slice(0, comma), m[1].slice(comma + 1)] : null;
}

export function compileJs(expr: string): JsCurve {
    const vector = splitVector(expr);
    if (vector) {
        const p = compileFormula(vector[0]);
        const q = compileFormula(vector[1]);
        return p && q ? { kind: 'vector', evaluate: p, evaluateQ: q } : INVALID;
    }

    let kind: CurveKind = 'explicit';
    let formula = expr;
    if (expr.includes('=')) {
        const sides = expr.split('=');
        if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) return INVALID;
        const lhs = sides[0].replace(/\s+/g, '');
        formula = sides[1];
        if (lhs === 'dy/dx' || lhs === "y'" || lhs === 'dy/dt') kind = 'slope';
        else if (lhs === 'r') kind = 'polar';
        else if (lhs !== 'y') {
            kind = 'implicit';
            formula = `(${sides[0]}) - (${sides[1]})`;
        }
    }
    const usesY = /(^|[^a-z])y([^a-z]|$)/.test(formula);
    if (kind === 'explicit' && usesY) {
        kind = 'implicit';
        if (expr.includes('=')) formula = `y - (${formula})`;
    }
    if (kind === 'explicit' && /theta/.test(formula)) kind = 'polar';

    const evaluate = compileFormula(formula);
    return evaluate ? { kind, evaluate } : INVALID;
}

export function sampleJs(curve: JsCurve, vp: SampleViewport): Float32Array {
    const out: number[] = [];
    const xSpan = vp.xMax - vp.xMin;
    const ySpan = vp.yMax - vp.yMin;
    const w = vp.widthPx;
    const h = vp.heightPx;
    const px = (x: number) => ((x - vp.xMin) / xSpan) * w;
    const py = (y: number) => h - ((y - vp.yMin) / ySpan) * h;

    if (curve.kind === 'explicit') sampleExplicit(curve, vp, px, py, out);
    else if (curve.kind === 'polar') {
        const steps = 2400;
        let lastX = NaN;
        let lastY = NaN;
        for (let i = 0; i <= steps; i++) {
            const theta = (i / steps) * 12 * Math.PI;
            const r = curve.evaluate(theta, 0);
            const x = px(r * Math.cos(theta));
            const y = py(r * Math.sin(theta));
            if (Number.isFinite(x + y + lastX + lastY)) out.push(lastX, lastY, x, y);
            lastX = x;
            lastY = y;
        }
    } else if (curve.kind === 'implicit') sampleImplicit(curve, vp, px, py, out);
    else if (curve.kind === 'vector' || curve.kind === 'slope') sampleArrows(curve, vp, px, py, out);
    return Float32Array.from(out);
}

type ToPx = (v: number) => number;

function sampleExplicit(curve: JsCurve, vp: SampleViewport, px: ToPx, py: ToPx, out: number[]) {
    const h = vp.heightPx;
    const lo = -2 * h;
    const hi = 3 * h;
    const clamp = (v: number) => Math.max(lo, Math.min(hi, v));
    const xSpan = vp.xMax - vp.xMin;

    const visit = (x0: number, y0: number, x1: number, y1: number, depth: number) => {
        const f0 = Number.isFinite(y0);
        const f1 = Number.isFinite(y1);
        if (!f0 && !f1) return;
        const a = py(y0);
        const b = py(y1);
        if ((a < lo && b < lo) || (a > hi && b > hi)) return;
        const xm = 0.5 * (x0 + x1);
        const ym = curve.evaluate(xm, 0);
        const error = Math.abs(py(ym) - 0.5 * (a + b));
        if (depth > 0 && !(error <= 0.6)) {
            visit(x0, y0, xm, ym, depth - 1);
            visit(xm, ym, x1, y1, depth - 1);
            return;
        }
        // A jump that survives five halvings is an asymptote or a step, not a curve.
        if (!f0 || !f1 || Math.abs(a - b) > h * 0.4) return;
        out.push(px(x0), clamp(a), px(x1), clamp(b));
    };

    const steps = Math.max(128, Math.ceil(vp.widthPx / 5));
    let x0 = vp.xMin;
    let y0 = curve.evaluate(x0, 0);
    for (let i = 1; i <= steps; i++) {
        const x1 = vp.xMin + (i / steps) * xSpan;
        const y1 = curve.evaluate(x1, 0);
        visit(x0, y0, x1, y1, 5);
        x0 = x1;
        y0 = y1;
    }
}

function sampleImplicit(curve: JsCurve, vp: SampleViewport, px: ToPx, py: ToPx, out: number[]) {
    const cols = Math.min(360, Math.max(8, Math.ceil(vp.widthPx / 5)));
    const rows = Math.min(260, Math.max(8, Math.ceil(vp.heightPx / 5)));
    const dx = (vp.xMax - vp.xMin) / cols;
    const dy = (vp.yMax - vp.yMin) / rows;
    const v = new Float64Array((cols + 1) * (rows + 1));
    for (let i = 0; i <= cols; i++) {
        for (let j = 0; j <= rows; j++) {
            v[i * (rows + 1) + j] = curve.evaluate(vp.xMin + i * dx, vp.yMin + j * dy);
        }
    }
    const cross = (ax: number, ay: number, va: number, bx: number, by: number, vb: number) => {
        const t = va / (va - vb);
        return [px(ax + t * (bx - ax)), py(ay + t * (by - ay))];
    };
    for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
            const x = vp.xMin + i * dx;
            const y = vp.yMin + j * dy;
            const c = [
                [x, y, v[i * (rows + 1) + j]],
                [x + dx, y, v[(i + 1) * (rows + 1) + j]],
                [x + dx, y + dy, v[(i + 1) * (rows + 1) + j + 1]],
                [x, y + dy, v[i * (rows + 1) + j + 1]],
            ];
            if (!c.every((p) => Number.isFinite(p[2]))) continue;
            const points: number[][] = [];
            for (let k = 0; k < 4; k++) {
                const a = c[k];
                const b = c[(k + 1) % 4];
                if (a[2] > 0 !== b[2] > 0) points.push(cross(a[0], a[1], a[2], b[0], b[1], b[2]));
            }
            for (let k = 0; k + 1 < points.length; k += 2) out.push(...points[k], ...points[k + 1]);
        }
    }
}

function sampleArrows(curve: JsCurve, vp: SampleViewport, px: ToPx, py: ToPx, out: number[]) {
    const xSpan = vp.xMax - vp.xMin;
    const ySpan = vp.yMax - vp.yMin;
    const raw = (ySpan * 68) / vp.heightPx;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const step = norm >= 5 ? mag * 5 : norm >= 2 ? mag * 2 : mag;
    const cell = Math.min((step / xSpan) * vp.widthPx, (step / ySpan) * vp.heightPx);
    for (let i = Math.floor(vp.xMin / step); i <= Math.ceil(vp.xMax / step); i++) {
        for (let j = Math.floor(vp.yMin / step); j <= Math.ceil(vp.yMax / step); j++) {
            const x = i * step;
            const y = j * step;
            const vx = curve.kind === 'slope' ? 1 : curve.evaluate(x, y);
            const vy = curve.kind === 'slope' ? curve.evaluate(x, y) : curve.evaluateQ!(x, y);
            const sx = (vx / xSpan) * vp.widthPx;
            const sy = -(vy / ySpan) * vp.heightPx;
            const m = Math.hypot(sx, sy);
            if (!(m > 1e-9)) continue;
            const len = cell * (0.35 + 0.35 * Math.tanh(Math.hypot(vx, vy) * 0.4));
            const ux = sx / m;
            const uy = sy / m;
            const x1 = px(x) + 0.5 * len * ux;
            const y1 = py(y) + 0.5 * len * uy;
            out.push(x1 - len * ux, y1 - len * uy, x1, y1);
            const head = len * 0.28;
            for (const side of [-0.469, 0.469]) {
                out.push(x1, y1, x1 + head * (-0.883 * ux - side * uy), y1 + head * (side * ux - 0.883 * uy));
            }
        }
    }
}

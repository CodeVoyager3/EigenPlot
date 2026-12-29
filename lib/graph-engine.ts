'use client';

import {
    computeJsFeaturePoints,
    explicitImplicitIntersections,
    FeaturePointType,
    type CompiledExplicitFn,
    type GraphFeaturePoint,
} from '@/lib/feature-points';
import { needsMathjs, normalizeExpression } from '@/lib/expression';
import { INTERSECTION_COLOR } from '@/lib/graph-colors';
import { eigenPlotWasm, type WasmViewport } from '@/lib/wasm-engine';
import type { JsCurve } from '@/lib/js-engine';

export type CurveKind =
    | 'empty' | 'pending' | 'invalid'
    | 'explicit' | 'implicit' | 'polar' | 'slope' | 'vector';
export type SampleViewport = WasmViewport;
export type Params = Record<string, number>;

interface Curve {
    kind: CurveKind;
    wasmId?: number;
    js?: JsCurve;
}

const WASM_KINDS: CurveKind[] = ['invalid', 'explicit', 'implicit', 'polar', 'slope', 'vector'];

/**
 * One entry point for drawing and measuring curves. WebAssembly does the work;
 * mathjs is fetched only if WASM cannot run or cannot parse an expression.
 */
class GraphEngine {
    private js: typeof import('@/lib/js-engine') | null = null;
    private jsLoading = false;
    private jsFailed = false;
    private jsCurves = new Map<string, JsCurve>();
    private wasmSettled = false;
    private started = false;
    private params: Params = {};
    private listeners = new Set<() => void>();
    private version = 0;

    /** Called whenever an answer may have changed because an engine finished loading. */
    subscribe = (listener: () => void): (() => void) => {
        this.listeners.add(listener);
        this.start();
        return () => this.listeners.delete(listener);
    };

    getVersion = (): number => this.version;

    private notify() {
        this.version++;
        this.listeners.forEach((l) => l());
    }

    private start() {
        if (this.started || typeof window === 'undefined') return;
        this.started = true;
        void eigenPlotWasm.init().then(() => {
            this.wasmSettled = true;
            // A saved or shared graph can set its sliders before the engine exists
            for (const [letter, value] of Object.entries(this.params)) {
                if (/^[a-z]$/.test(letter)) eigenPlotWasm.setParam(letter, value);
            }
            this.notify();
        });
    }

    private loadJs() {
        if (this.jsLoading) return;
        this.jsLoading = true;
        import('@/lib/js-engine')
            .then((module) => {
                this.js = module;
                module.setJsParams(this.params);
            })
            .catch(() => {
                this.jsFailed = true;
            })
            .finally(() => this.notify());
    }

    private curve(expression: string): Curve {
        const text = normalizeExpression(expression);
        if (!text) return { kind: 'empty' };
        if (!this.wasmSettled) return { kind: 'pending' };
        if (eigenPlotWasm.isReady()) {
            const { id, type } = eigenPlotWasm.compile(text);
            if (type > 0) return { kind: WASM_KINDS[type], wasmId: id };
            if (!needsMathjs(text)) return { kind: 'invalid' };
        }
        if (this.jsFailed) return { kind: 'invalid' };
        if (!this.js) {
            this.loadJs();
            return { kind: 'pending' };
        }
        let js = this.jsCurves.get(text);
        if (!js) {
            js = this.js.compileJs(text);
            if (this.jsCurves.size > 200) this.jsCurves.clear();
            this.jsCurves.set(text, js);
        }
        return { kind: js.kind, js };
    }

    kind(expression: string): CurveKind {
        return this.curve(expression).kind;
    }

    setParams(params: Params): void {
        if (params === this.params) return;
        for (const key of new Set([...Object.keys(this.params), ...Object.keys(params)])) {
            if (/^[a-z]$/.test(key)) eigenPlotWasm.setParam(key, params[key] ?? 1);
        }
        this.params = params;
        this.js?.setJsParams(params);
    }

    /** Screen-space segments [x0, y0, x1, y1, ...]. Copy them if kept past the next call. */
    sample(expression: string, vp: SampleViewport): Float32Array | null {
        const c = this.curve(expression);
        if (c.wasmId !== undefined) return eigenPlotWasm.sample(c.wasmId, vp);
        return c.js && this.js ? this.js.sampleJs(c.js, vp) : null;
    }

    evaluate(expression: string, x: number, y = 0): number {
        const c = this.curve(expression);
        if (c.wasmId !== undefined) return eigenPlotWasm.evaluate(c.wasmId, x, y);
        return c.js ? c.js.evaluate(x, y) : NaN;
    }

    /** Roots, extrema, y-intercepts and crossings inside the viewport. */
    features(curves: { expression: string; color: string }[], vp: SampleViewport): GraphFeaturePoint[] {
        const out: GraphFeaturePoint[] = [];
        const explicit: (CompiledExplicitFn & { wasmId?: number })[] = [];
        const implicit: { id: string; evaluate: (x: number, y: number) => number }[] = [];
        for (const { expression, color } of curves) {
            const c = this.curve(expression);
            const evaluate = c.js
                ? c.js.evaluate
                : (x: number, y: number) => eigenPlotWasm.evaluate(c.wasmId!, x, y);
            if (c.kind === 'explicit') {
                explicit.push({ id: expression, color, evalX: (x) => evaluate(x, 0), wasmId: c.wasmId });
            } else if (c.kind === 'implicit') {
                implicit.push({ id: expression, evaluate });
            }
        }

        const read = (buffer: Float64Array | null, color: string, source: string) => {
            for (let i = 0; buffer && i + 4 < buffer.length; i += 5) {
                out.push({
                    mathX: buffer[i + 2],
                    mathY: buffer[i + 3],
                    type: buffer[i + 4] as FeaturePointType,
                    color,
                    source,
                });
            }
        };

        if (explicit.every((c) => c.wasmId !== undefined)) {
            for (const c of explicit) read(eigenPlotWasm.features(c.wasmId!, vp), c.color, c.id);
            for (let i = 0; i < explicit.length; i++) {
                for (let j = i + 1; j < explicit.length; j++) {
                    const [a, b] = [explicit[i], explicit[j]];
                    read(
                        eigenPlotWasm.intersections(a.wasmId!, b.wasmId!, vp),
                        INTERSECTION_COLOR,
                        `${a.id}\n${b.id}`
                    );
                }
            }
        } else {
            out.push(...computeJsFeaturePoints(explicit, vp));
        }
        for (const e of explicit) {
            for (const i of implicit) explicitImplicitIntersections(e, i, vp, out);
        }
        return out;
    }
}

export const graphEngine = new GraphEngine();

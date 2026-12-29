'use client';

/** Thin bridge over the C ABI in engine/src/wasm_api.cpp. Use graph-engine.ts instead of this directly. */

export interface WasmViewport {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
    widthPx: number;
    heightPx: number;
}

type ViewportArgs = [
    xMin: number, xMax: number, yMin: number, yMax: number, widthPx: number, heightPx: number,
];

interface EmscriptenEigenPlotModule {
    HEAPF32: Float32Array;
    HEAPF64: Float64Array;
    ccall: (ident: string, returnType: string | null, argTypes: string[], args: unknown[]) => number;
    _engine_init: () => void;
    _engine_set_param: (paramIdx: number, val: number) => void;
    _engine_remove_equation: (eqId: number) => void;
    _engine_eval: (eqId: number, x: number, y: number) => number;
    _engine_sample_equation: (eqId: number, ...vp: ViewportArgs) => number;
    _engine_get_vertex_buffer_ptr: () => number;
    _engine_compute_features: (eqId: number, ...vp: ViewportArgs) => number;
    _engine_compute_intersections: (eqIdA: number, eqIdB: number, ...vp: ViewportArgs) => number;
    _engine_get_feature_buffer_ptr: () => number;
}

const MAX_COMPILED = 256;

const viewportArgs = (vp: WasmViewport): ViewportArgs => [
    vp.xMin, vp.xMax, vp.yMin, vp.yMax, vp.widthPx, vp.heightPx,
];

class EigenPlotWasmBridge {
    private module: EmscriptenEigenPlotModule | null = null;
    private initPromise: Promise<boolean> | null = null;
    /** Compiled formulas by text, so canvases and thumbnails share them. Oldest use first. */
    private compiled = new Map<string, { id: number; type: number }>();
    private nextId = 1;

    init(): Promise<boolean> {
        this.initPromise ??= (async () => {
            try {
                const factory = (await import('@/lib/wasm/eigenplot_engine.mjs')).default as () => Promise<EmscriptenEigenPlotModule>;
                // No locateFile: the bundler rewrites the module's own URL to a hashed asset
                // under /_next/static, which is cached for good and skips the auth middleware
                const instance = await factory();
                instance._engine_init();
                this.module = instance;
                return true;
            } catch (err) {
                console.warn('[EigenPlot] WebAssembly engine unavailable, using the JavaScript one.', err);
                return false;
            }
        })();
        return this.initPromise;
    }

    isReady(): boolean {
        return this.module !== null;
    }

    setParam(letter: string, value: number): void {
        this.module?._engine_set_param(letter.charCodeAt(0) - 97, value);
    }

    /** Returns the engine id and EquationType (0 = the parser rejected it). */
    compile(expression: string): { id: number; type: number } {
        if (!this.module) return { id: 0, type: 0 };
        let entry = this.compiled.get(expression);
        if (entry) {
            this.compiled.delete(expression); // re-inserted below as most recent
        } else {
            const id = this.nextId++;
            const type = this.module.ccall(
                'engine_compile_equation', 'number', ['number', 'string'], [id, expression]
            );
            entry = { id, type };
        }
        this.compiled.set(expression, entry);
        if (this.compiled.size > MAX_COMPILED) {
            const [oldest, { id }] = this.compiled.entries().next().value!;
            this.module._engine_remove_equation(id);
            this.compiled.delete(oldest);
        }
        return entry;
    }

    evaluate(id: number, x: number, y: number): number {
        return this.module ? this.module._engine_eval(id, x, y) : NaN;
    }

    /** View straight into WASM memory. Valid only until the next engine call. */
    sample(id: number, vp: WasmViewport): Float32Array | null {
        if (!this.module) return null;
        const count = this.module._engine_sample_equation(id, ...viewportArgs(vp));
        if (count <= 0) return null;
        const offset = this.module._engine_get_vertex_buffer_ptr() >> 2;
        return this.module.HEAPF32.subarray(offset, offset + count);
    }

    /** Five doubles per point: px, py, x, y, FeatureType. Valid only until the next engine call. */
    features(id: number, vp: WasmViewport): Float64Array | null {
        if (!this.module) return null;
        return this.featureView(this.module._engine_compute_features(id, ...viewportArgs(vp)));
    }

    intersections(idA: number, idB: number, vp: WasmViewport): Float64Array | null {
        if (!this.module) return null;
        return this.featureView(
            this.module._engine_compute_intersections(idA, idB, ...viewportArgs(vp))
        );
    }

    private featureView(count: number): Float64Array | null {
        if (!this.module || count <= 0) return null;
        const offset = this.module._engine_get_feature_buffer_ptr() >> 3;
        return this.module.HEAPF64.subarray(offset, offset + count);
    }
}

export const eigenPlotWasm = new EigenPlotWasmBridge();

/** Shapes and validation shared by the autosave client and its API route. */

export interface SavedEquation {
    id: string;
    expression: string;
    color: string;
    visible: boolean;
    /** Milliseconds; decides list order. */
    createdAt: number;
}

export interface SavedView {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
}

/** Only what changed since the last save the server confirmed. */
export interface ProjectChanges {
    upserts: SavedEquation[];
    deletes: string[];
    viewport?: SavedView;
    params?: Record<string, number>;
}

export const MAX_EQUATIONS = 500;
export const MAX_EXPRESSION_LENGTH = 2000;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const COLOR = /^#[0-9a-fA-F]{3,8}$/;

const isRecord = (v: unknown): v is Record<string, unknown> =>
    typeof v === 'object' && v !== null && !Array.isArray(v);

export function parseViewport(v: unknown): SavedView | undefined {
    if (!isRecord(v)) return undefined;
    const { xMin, xMax, yMin, yMax } = v;
    if (![xMin, xMax, yMin, yMax].every((n) => typeof n === 'number' && Number.isFinite(n))) {
        return undefined;
    }
    const view = { xMin, xMax, yMin, yMax } as SavedView;
    return view.xMax > view.xMin && view.yMax > view.yMin ? view : undefined;
}

export function parseParams(v: unknown): Record<string, number> {
    const out: Record<string, number> = {};
    if (!isRecord(v)) return out;
    for (const [key, value] of Object.entries(v)) {
        if (/^[a-z]$/.test(key) && typeof value === 'number' && Number.isFinite(value)) {
            out[key] = value;
        }
    }
    return out;
}

function parseEquation(v: unknown): SavedEquation | null {
    if (!isRecord(v)) return null;
    const { id, expression, color, visible, createdAt } = v;
    if (typeof id !== 'string' || !ID.test(id)) return null;
    if (typeof expression !== 'string' || expression.length > MAX_EXPRESSION_LENGTH) return null;
    if (typeof color !== 'string' || !COLOR.test(color)) return null;
    if (typeof visible !== 'boolean') return null;
    if (typeof createdAt !== 'number' || !(createdAt > 0) || createdAt > 8.64e15) return null;
    return { id, expression, color, visible, createdAt };
}

/** Returns null when anything is malformed: a save is applied whole or not at all. */
export function parseChanges(v: unknown): ProjectChanges | null {
    if (!isRecord(v) || !Array.isArray(v.upserts) || !Array.isArray(v.deletes)) return null;
    if (v.upserts.length > MAX_EQUATIONS || v.deletes.length > MAX_EQUATIONS) return null;
    const upserts = v.upserts.map(parseEquation);
    if (upserts.some((e) => e === null)) return null;
    if (!v.deletes.every((id): id is string => typeof id === 'string' && ID.test(id))) return null;
    const viewport = v.viewport === undefined ? undefined : parseViewport(v.viewport);
    if (v.viewport !== undefined && !viewport) return null;
    return {
        upserts: upserts as SavedEquation[],
        deletes: v.deletes,
        viewport,
        params: v.params === undefined ? undefined : parseParams(v.params),
    };
}

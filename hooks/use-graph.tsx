'use client';

import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { recoverState, useAutosave, type GraphSnapshot, type SaveStatus } from '@/hooks/use-autosave';
import { colorForIndex, CURVE_COLORS } from '@/lib/graph-colors';
import { decodeGraphState } from '@/lib/graph-share';
import { parseChanges, parseParams, parseViewport } from '@/lib/project-state';

export interface Equation {
    id: string;
    expression: string;
    color: string;
    visible: boolean;
    /** Milliseconds; decides list order. */
    createdAt: number;
}

export interface Viewport {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
}

/** What undo restores. The viewport is left out: undoing a pan would be surprising. */
interface HistoryEntry {
    equations: Equation[];
    params: Record<string, number>;
}

interface GraphContextType {
    projectId?: string;
    projectName?: string;
    equations: Equation[];
    params: Record<string, number>;
    viewport: Viewport;
    /** Always what is on screen, including mid-gesture. Written by the canvas. */
    viewportRef: React.RefObject<Viewport>;
    /** The address held a share link that could not be read. */
    brokenLink: boolean;
    /** The visitor's own graph was set aside and can be brought back. */
    hasEarlierGraph: boolean;
    openEarlierGraph: () => void;
    forgetEarlierGraph: () => void;
    /** True once earlier work has been loaded, so new input lands after it. */
    restored: boolean;
    saveStatus: SaveStatus;
    retrySave: () => void;
    isFullscreen: boolean;
    setIsFullscreen: (fullscreen: boolean) => void;
    toggleFullscreen: () => void;
    addEquation: (expression: string) => string;
    addEquations: (expressions: string[]) => void;
    removeEquation: (id: string) => void;
    updateEquation: (id: string, expression: string) => void;
    updateEquationColor: (id: string, color: string) => void;
    toggleVisibility: (id: string) => void;
    toggleAllVisibility: () => void;
    clearEquations: () => void;
    setParam: (letter: string, value: number) => void;
    setViewport: (viewport: Viewport) => void;
    zoom: (factor: number) => void;
    undo: () => void;
    redo: () => void;
    canUndo: boolean;
    canRedo: boolean;
}

const GraphContext = createContext<GraphContextType | undefined>(undefined);

export const DEFAULT_VIEWPORT: Viewport = { xMin: -10, xMax: 10, yMin: -10, yMax: 10 };
export const MIN_SPAN = 1e-9;
export const MAX_SPAN = 1e9;
const GUEST_KEY = 'eigenplot:guest';
/** A visitor's own graph, set aside when they start working on one from a link. */
const EARLIER_KEY = 'eigenplot:guest-earlier';
const HISTORY_LIMIT = 100;

const newId = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `eq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

export function zoomViewport(vp: Viewport, factor: number, cx: number, cy: number): Viewport {
    const w = vp.xMax - vp.xMin;
    const h = vp.yMax - vp.yMin;
    const f = Math.min(
        Math.max(factor, MIN_SPAN / Math.min(w, h)),
        Math.max(1e-12, MAX_SPAN / Math.max(w, h))
    );
    return {
        xMin: cx - (cx - vp.xMin) * f,
        xMax: cx + (vp.xMax - cx) * f,
        yMin: cy - (cy - vp.yMin) * f,
        yMax: cy + (vp.yMax - cy) * f,
    };
}

/** A graph kept in this browser for a visitor without an account; null when there is none. */
function readGuestGraph(key = GUEST_KEY): GraphSnapshot | null {
    try {
        const raw = JSON.parse(localStorage.getItem(key) ?? 'null') as Record<string, unknown> | null;
        const changes = raw && parseChanges({ upserts: raw.equations, deletes: [] });
        if (!raw || !changes || !changes.upserts.some((e) => e.expression.trim())) return null;
        return {
            equations: changes.upserts,
            viewport: parseViewport(raw.viewport) ?? DEFAULT_VIEWPORT,
            params: parseParams(raw.params),
        };
    } catch {
        return null;
    }
}

function writeGuestGraph(key: string, graph: GraphSnapshot | null) {
    try {
        if (graph) localStorage.setItem(key, JSON.stringify(graph));
        else localStorage.removeItem(key);
    } catch {
        // Storage blocked: the graph simply will not survive a reload
    }
}

export function GraphProvider({
    children,
    initialEquations = [],
    initialViewport,
    initialParams,
    projectId,
    projectName,
    updatedAt = 0,
}: {
    children: ReactNode;
    initialEquations?: Equation[];
    initialViewport?: Viewport;
    initialParams?: Record<string, number>;
    projectId?: string;
    projectName?: string;
    updatedAt?: number;
}) {
    const [equations, setEquations] = useState<Equation[]>(initialEquations);
    const [params, setParams] = useState<Record<string, number>>(initialParams ?? {});
    const [viewport, setViewportState] = useState<Viewport>(initialViewport ?? DEFAULT_VIEWPORT);
    const viewportRef = useRef<Viewport>(viewport);
    const [restored, setRestored] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [brokenLink, setBrokenLink] = useState(false);
    const [hasEarlierGraph, setHasEarlierGraph] = useState(false);
    /** What a link opened. Until it is changed, the visitor's own graph stays as it was. */
    const fromLink = useRef<HistoryEntry | null>(null);

    const snapshot = useMemo<GraphSnapshot>(
        () => ({ equations, viewport, params }),
        [equations, viewport, params]
    );
    const { status, retry, setBase } = useAutosave(projectId, snapshot, restored);

    const load = useCallback((state: GraphSnapshot) => {
        setEquations(state.equations);
        setParams(state.params);
        viewportRef.current = state.viewport;
        setViewportState(state.viewport);
    }, []);

    // Runs once after hydration, because all of these sources exist only in the browser
    const initial = useRef({ snapshot, updatedAt });
    useEffect(() => {
        let active = true;
        const restore = async () => {
            if (projectId) {
                const { base, state } = recoverState(
                    projectId, initial.current.snapshot, initial.current.updatedAt
                );
                setBase(base);
                if (state !== initial.current.snapshot) load(state);
            } else {
                const token = new URLSearchParams(window.location.search).get('s');
                const shared = token ? await decodeGraphState(token) : null;
                if (!active) return;
                // A new description from the home page starts a fresh graph
                const fresh = new URLSearchParams(window.location.search).has('q');
                const state = shared ?? (fresh ? null : readGuestGraph());
                if (shared || fresh) {
                    const opened = shared ?? initial.current.snapshot;
                    fromLink.current = { equations: opened.equations, params: opened.params };
                }
                setBrokenLink(token !== null && !shared);
                setHasEarlierGraph(readGuestGraph(EARLIER_KEY) !== null);
                if (state) load(state);
            }
            if (active) setRestored(true);
        };
        void restore();
        return () => {
            active = false;
        };
    }, [projectId, load, setBase]);

    useEffect(() => {
        if (projectId || !restored) return;
        const opened = fromLink.current;
        if (opened) {
            if (snapshot.equations === opened.equations && snapshot.params === opened.params) return;
            // First change: from here on this is the visitor's graph, so keep the one it replaces
            fromLink.current = null;
            const earlier = readGuestGraph();
            if (earlier) writeGuestGraph(EARLIER_KEY, earlier);
            // Reloading must bring back the edited graph, not the link's original
            const url = new URL(window.location.href);
            url.searchParams.delete('s');
            window.history.replaceState(null, '', url);
        }
        const timer = setTimeout(() => {
            writeGuestGraph(GUEST_KEY, snapshot);
            setHasEarlierGraph(readGuestGraph(EARLIER_KEY) !== null);
        }, 300);
        return () => clearTimeout(timer);
    }, [projectId, restored, snapshot]);

    // ---- undo history: one step per action, with a burst of typing counted as one
    const [history, setHistory] = useState<{ past: HistoryEntry[]; future: HistoryEntry[] }>({
        past: [],
        future: [],
    });
    const lastEdit = useRef<{ key: string; at: number }>({ key: '', at: 0 });
    const state = useRef<HistoryEntry>({ equations, params });
    useEffect(() => {
        state.current = { equations, params };
    }, [equations, params]);

    const commit = useCallback((key: string | null, next: Partial<HistoryEntry>) => {
        const now = Date.now();
        const continues = key !== null && lastEdit.current.key === key && now - lastEdit.current.at < 1000;
        lastEdit.current = { key: key ?? '', at: now };
        const before = state.current;
        if (!continues) {
            setHistory((h) => ({ past: [...h.past.slice(1 - HISTORY_LIMIT), before], future: [] }));
        }
        state.current = { ...before, ...next };
        if (next.equations) setEquations(next.equations);
        if (next.params) setParams(next.params);
    }, []);

    const travel = useCallback(
        (from: 'past' | 'future') => {
            const stack = history[from];
            const target = from === 'past' ? stack[stack.length - 1] : stack[0];
            if (!target) return;
            const here = state.current;
            setHistory(
                from === 'past'
                    ? { past: stack.slice(0, -1), future: [here, ...history.future] }
                    : { past: [...history.past, here], future: stack.slice(1) }
            );
            lastEdit.current = { key: '', at: 0 };
            state.current = target;
            setEquations(target.equations);
            setParams(target.params);
        },
        [history]
    );

    const openEarlierGraph = useCallback(() => {
        const earlier = readGuestGraph(EARLIER_KEY);
        if (!earlier) return;
        // Swap rather than replace, so neither graph is lost
        const here = state.current.equations.some((e) => e.expression.trim())
            ? { ...state.current, viewport: viewportRef.current }
            : null;
        writeGuestGraph(EARLIER_KEY, here);
        setHasEarlierGraph(here !== null);
        setHistory({ past: [], future: [] });
        load(earlier);
    }, [load]);

    const forgetEarlierGraph = useCallback(() => {
        writeGuestGraph(EARLIER_KEY, null);
        setHasEarlierGraph(false);
    }, []);

    const append = useCallback(
        (expressions: string[]): string[] => {
            const list = [...state.current.equations];
            const ids: string[] = [];
            for (const expression of expressions) {
                const used = new Set(list.map((e) => e.color));
                const free = CURVE_COLORS.find((c) => !used.has(c.value))?.value;
                const id = newId();
                ids.push(id);
                list.push({
                    id,
                    expression,
                    color: free ?? colorForIndex(list.length),
                    visible: true,
                    createdAt: Math.max(Date.now(), (list[list.length - 1]?.createdAt ?? 0) + 1),
                });
            }
            commit(null, { equations: list });
            return ids;
        },
        [commit]
    );

    const patch = useCallback(
        (id: string, change: Partial<Equation>, key: string | null) =>
            commit(key, {
                equations: state.current.equations.map((e) => (e.id === id ? { ...e, ...change } : e)),
            }),
        [commit]
    );

    const setViewport = useCallback((next: Viewport) => {
        viewportRef.current = next;
        setViewportState(next);
    }, []);

    const value = useMemo<GraphContextType>(
        () => ({
            projectId,
            projectName,
            equations,
            params,
            viewport,
            viewportRef,
            brokenLink,
            hasEarlierGraph,
            openEarlierGraph,
            forgetEarlierGraph,
            restored,
            saveStatus: status,
            retrySave: retry,
            isFullscreen,
            setIsFullscreen,
            toggleFullscreen: () => setIsFullscreen((v) => !v),
            addEquation: (expression) => append([expression])[0],
            addEquations: (expressions) => {
                // Fill the row the user left empty instead of leaving a gap
                const blank = state.current.equations.filter((e) => !e.expression.trim());
                if (blank.length > 0) {
                    state.current = {
                        ...state.current,
                        equations: state.current.equations.filter((e) => e.expression.trim()),
                    };
                }
                append(expressions);
            },
            removeEquation: (id) =>
                commit(null, { equations: state.current.equations.filter((e) => e.id !== id) }),
            updateEquation: (id, expression) => patch(id, { expression }, `text:${id}`),
            updateEquationColor: (id, color) => patch(id, { color }, null),
            toggleVisibility: (id) =>
                patch(id, { visible: !state.current.equations.find((e) => e.id === id)?.visible }, null),
            toggleAllVisibility: () => {
                const visible = !state.current.equations.some((e) => e.visible);
                commit(null, { equations: state.current.equations.map((e) => ({ ...e, visible })) });
            },
            clearEquations: () => commit(null, { equations: [] }),
            setParam: (letter, v) =>
                commit(`param:${letter}`, { params: { ...state.current.params, [letter]: v } }),
            setViewport,
            zoom: (factor) => {
                const vp = viewportRef.current;
                setViewport(
                    zoomViewport(vp, factor, (vp.xMin + vp.xMax) / 2, (vp.yMin + vp.yMax) / 2)
                );
            },
            undo: () => travel('past'),
            redo: () => travel('future'),
            canUndo: history.past.length > 0,
            canRedo: history.future.length > 0,
        }),
        [
            projectId, projectName, equations, params, viewport, restored, status, retry, isFullscreen,
            append, commit, patch, setViewport, travel, history,
            brokenLink, hasEarlierGraph, openEarlierGraph, forgetEarlierGraph,
        ]
    );

    return <GraphContext.Provider value={value}>{children}</GraphContext.Provider>;
}

export function useGraph() {
    const context = useContext(GraphContext);
    if (!context) {
        throw new Error('useGraph must be used within a GraphProvider');
    }
    return context;
}

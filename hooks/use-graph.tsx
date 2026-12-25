'use client';

import React, {
    createContext,
    useContext,
    useState,
    useRef,
    useEffect,
    ReactNode,
    useCallback,
} from 'react';
import {
    addEquationAction,
    removeEquationAction,
    toggleVisibilityAction,
    updateEquationAction,
    updateEquationColorAction,
    updateProjectViewportAction,
} from '@/app/dashboard/[projectId]/actions';
import { decodeGraphState } from '@/lib/graph-share';

export interface Equation {
    id: string;
    expression: string;
    color: string;
    visible: boolean;
}

export interface Viewport {
    xMin: number;
    xMax: number;
    yMin: number;
    yMax: number;
}

interface GraphContextType {
    equations: Equation[];
    viewport: Viewport;
    viewportRef: React.MutableRefObject<Viewport>;
    isFullscreen: boolean;
    setIsFullscreen: (fullscreen: boolean) => void;
    toggleFullscreen: () => void;
    addEquation: (expression: string) => void;
    removeEquation: (id: string) => void;
    updateEquation: (id: string, expression: string) => void;
    updateEquationColor: (id: string, color: string) => void;
    toggleVisibility: (id: string) => void;
    toggleAllVisibility: () => void;
    clearEquations: () => void;
    setViewport: (viewport: Viewport) => void;
    commitViewport: (viewport: Viewport) => void;
    pan: (dx: number, dy: number) => void;
    zoom: (factor: number, centerX?: number, centerY?: number) => void;
}

const GraphContext = createContext<GraphContextType | undefined>(undefined);

const DEFAULT_VIEWPORT: Viewport = {
    xMin: -10,
    xMax: 10,
    yMin: -10,
    yMax: 10,
};

const COLORS = [
    '#2563eb', // blue-600
    '#dc2626', // red-600
    '#16a34a', // green-600
    '#9333ea', // purple-600
    '#ea580c', // orange-600
    '#0891b2', // cyan-600
];

export function GraphProvider({
    children,
    initialEquations = [],
    initialViewport,
    projectId,
}: {
    children: ReactNode;
    initialEquations?: Equation[];
    initialViewport?: Viewport;
    projectId?: string;
}) {
    const debounceTimers = useRef<{ [key: string]: ReturnType<typeof setTimeout> }>({});
    const viewportSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [equations, setEquations] = useState<Equation[]>(
        initialEquations.length > 0 || projectId ? initialEquations : []
    );

    const startingViewport = initialViewport ?? DEFAULT_VIEWPORT;
    const [viewport, setViewportState] = useState<Viewport>(startingViewport);
    const viewportRef = useRef<Viewport>(startingViewport);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const toggleFullscreen = useCallback(() => {
        setIsFullscreen((prev) => !prev);
    }, []);

    useEffect(() => {
        viewportRef.current = viewport;
    }, [viewport]);

    useEffect(() => {
        if (projectId || initialEquations.length > 0 || typeof window === 'undefined') {
            return;
        }
        const token = new URLSearchParams(window.location.search).get('s');
        if (!token) return;

        let active = true;
        decodeGraphState(token).then((decoded) => {
            if (!active || !decoded) return;
            if (decoded.equations.length > 0) {
                setEquations(decoded.equations);
            }
            viewportRef.current = decoded.viewport;
            setViewportState(decoded.viewport);
        });
        return () => {
            active = false;
        };
    }, [projectId, initialEquations.length]);

    const scheduleViewportPersist = useCallback(
        (vp: Viewport) => {
            if (!projectId) return;
            if (viewportSaveTimer.current) {
                clearTimeout(viewportSaveTimer.current);
            }
            viewportSaveTimer.current = setTimeout(() => {
                updateProjectViewportAction(projectId, vp);
                viewportSaveTimer.current = null;
            }, 800);
        },
        [projectId]
    );

    const commitViewport = useCallback(
        (nextViewport: Viewport) => {
            viewportRef.current = nextViewport;
            setViewportState(nextViewport);
            scheduleViewportPersist(nextViewport);
        },
        [scheduleViewportPersist]
    );

    const addEquation = useCallback(
        async (expression: string) => {
            const tempId = Math.random().toString(36).slice(2, 11);
            const color = COLORS[equations.length % COLORS.length];
            const newEq: Equation = {
                id: tempId,
                expression,
                color,
                visible: true,
            };

            setEquations((prev) => [...prev, newEq]);

            if (projectId) {
                const { data, error } = await addEquationAction(projectId, expression, color);
                if (error) {
                    console.error('Failed to save equation:', error);
                    setEquations((prev) => prev.filter((eq) => eq.id !== tempId));
                } else if (data) {
                    setEquations((prev) =>
                        prev.map((eq) => (eq.id === tempId ? { ...eq, id: data.id } : eq))
                    );
                }
            }
        },
        [equations.length, projectId]
    );

    const removeEquation = useCallback(
        async (id: string) => {
            setEquations((prev) => prev.filter((eq) => eq.id !== id));
            if (projectId) {
                await removeEquationAction(id);
            }
        },
        [projectId]
    );

    const toggleVisibility = useCallback(
        async (id: string) => {
            const eq = equations.find((e) => e.id === id);
            if (!eq) return;

            const newVisible = !eq.visible;
            setEquations((prev) =>
                prev.map((e) => (e.id === id ? { ...e, visible: newVisible } : e))
            );

            if (projectId) {
                await toggleVisibilityAction(id, newVisible);
            }
        },
        [equations, projectId]
    );

    const setViewport = useCallback(
        (newViewport: Viewport) => {
            commitViewport(newViewport);
        },
        [commitViewport]
    );

    const pan = useCallback(
        (dx: number, dy: number) => {
            const prev = viewportRef.current;
            const next: Viewport = {
                xMin: prev.xMin - dx,
                xMax: prev.xMax - dx,
                yMin: prev.yMin - dy,
                yMax: prev.yMax - dy,
            };
            commitViewport(next);
        },
        [commitViewport]
    );

    const zoom = useCallback(
        (factor: number, centerX?: number, centerY?: number) => {
            const prev = viewportRef.current;
            const MIN_ZOOM_RANGE = 1e-9;
            const MAX_ZOOM_RANGE = 1e9;

            const currentWidth = prev.xMax - prev.xMin;
            const currentHeight = prev.yMax - prev.yMin;
            let effectiveFactor = factor;
            const projectedWidth = currentWidth * factor;
            const projectedHeight = currentHeight * factor;

            if (projectedWidth < MIN_ZOOM_RANGE || projectedHeight < MIN_ZOOM_RANGE) {
                effectiveFactor = Math.max(
                    MIN_ZOOM_RANGE / currentWidth,
                    MIN_ZOOM_RANGE / currentHeight
                );
            } else if (projectedWidth > MAX_ZOOM_RANGE || projectedHeight > MAX_ZOOM_RANGE) {
                effectiveFactor = Math.min(
                    MAX_ZOOM_RANGE / currentWidth,
                    MAX_ZOOM_RANGE / currentHeight
                );
            }

            const cx = centerX ?? (prev.xMin + prev.xMax) / 2;
            const cy = centerY ?? (prev.yMin + prev.yMax) / 2;

            const next: Viewport = {
                xMin: cx - (cx - prev.xMin) * effectiveFactor,
                xMax: cx + (prev.xMax - cx) * effectiveFactor,
                yMin: cy - (cy - prev.yMin) * effectiveFactor,
                yMax: cy + (prev.yMax - cy) * effectiveFactor,
            };
            commitViewport(next);
        },
        [commitViewport]
    );

    const updateEquation = useCallback(
        (id: string, expression: string) => {
            setEquations((prev) =>
                prev.map((eq) => (eq.id === id ? { ...eq, expression } : eq))
            );

            if (projectId) {
                if (debounceTimers.current[id]) {
                    clearTimeout(debounceTimers.current[id]);
                }

                debounceTimers.current[id] = setTimeout(async () => {
                    await updateEquationAction(id, expression);
                    delete debounceTimers.current[id];
                }, 1000);
            }
        },
        [projectId]
    );

    const updateEquationColor = useCallback(
        async (id: string, color: string) => {
            setEquations((prev) =>
                prev.map((eq) => (eq.id === id ? { ...eq, color } : eq))
            );

            if (projectId) {
                await updateEquationColorAction(id, color);
            }
        },
        [projectId]
    );

    const toggleAllVisibility = useCallback(async () => {
        if (equations.length === 0) return;
        const anyVisible = equations.some((eq) => eq.visible);
        const nextVisible = !anyVisible;
        setEquations((prev) => prev.map((eq) => ({ ...eq, visible: nextVisible })));

        if (projectId) {
            await Promise.all(
                equations.map((eq) => toggleVisibilityAction(eq.id, nextVisible))
            );
        }
    }, [equations, projectId]);

    const clearEquations = useCallback(async () => {
        const toDelete = [...equations];
        setEquations([]);
        if (projectId) {
            await Promise.all(toDelete.map((eq) => removeEquationAction(eq.id)));
        }
    }, [equations, projectId]);

    return (
        <GraphContext.Provider
            value={{
                equations,
                viewport,
                viewportRef,
                isFullscreen,
                setIsFullscreen,
                toggleFullscreen,
                addEquation,
                removeEquation,
                updateEquation,
                updateEquationColor,
                toggleVisibility,
                toggleAllVisibility,
                clearEquations,
                setViewport,
                commitViewport,
                pan,
                zoom,
            }}
        >
            {children}
        </GraphContext.Provider>
    );
}

export function useGraph() {
    const context = useContext(GraphContext);
    if (!context) {
        throw new Error('useGraph must be used within a GraphProvider');
    }
    return context;
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectChanges, SavedEquation, SavedView } from '@/lib/project-state';

export interface GraphSnapshot {
    equations: SavedEquation[];
    viewport: SavedView;
    params: Record<string, number>;
}

export type SaveStatus =
    | 'local' // not a saved project
    | 'saved'
    | 'saving'
    | 'offline' // will retry by itself
    | 'signed-out'
    | 'error';

const DEBOUNCE_MS = 400;
const RETRY_MS = [2000, 5000, 10000, 30000];
const KEEPALIVE_LIMIT = 60_000; // browsers reject keepalive bodies over 64 KB

const sameEquation = (a: SavedEquation, b: SavedEquation) =>
    a.expression === b.expression && a.color === b.color && a.visible === b.visible;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function diff(from: GraphSnapshot, to: GraphSnapshot): ProjectChanges | null {
    const before = new Map(from.equations.map((e) => [e.id, e]));
    const after = new Set(to.equations.map((e) => e.id));
    const changes: ProjectChanges = {
        upserts: to.equations.filter((e) => {
            const old = before.get(e.id);
            return !old || !sameEquation(old, e);
        }),
        deletes: from.equations.filter((e) => !after.has(e.id)).map((e) => e.id),
    };
    if (!same(from.viewport, to.viewport)) changes.viewport = to.viewport;
    if (!same(from.params, to.params)) changes.params = to.params;
    const empty =
        !changes.upserts.length && !changes.deletes.length && !changes.viewport && !changes.params;
    return empty ? null : changes;
}

function apply(base: GraphSnapshot, changes: ProjectChanges): GraphSnapshot {
    const gone = new Set(changes.deletes);
    const byId = new Map(base.equations.filter((e) => !gone.has(e.id)).map((e) => [e.id, e]));
    for (const e of changes.upserts) byId.set(e.id, e);
    return {
        equations: [...byId.values()].sort((a, b) => a.createdAt - b.createdAt),
        viewport: changes.viewport ?? base.viewport,
        params: changes.params ?? base.params,
    };
}

/** Newest confirmed state per project, for when Back restores a page the router had cached. */
const confirmed = new Map<string, { state: GraphSnapshot; updatedAt: number }>();
let lastFlush: Promise<unknown> | null = null;

/** The save started by a page that was just left, or null when nothing is on its way. */
export const pendingSaves = (): Promise<unknown> | null => lastFlush;

const backupKey = (projectId: string) => `eigenplot:unsaved:${projectId}`;

function writeBackup(projectId: string, changes: ProjectChanges | null) {
    try {
        if (changes) {
            localStorage.setItem(backupKey(projectId), JSON.stringify({ at: Date.now(), changes }));
        } else {
            localStorage.removeItem(backupKey(projectId));
        }
    } catch {
        // Private browsing or full storage: the network save still runs
    }
}

/** What the page should start from: cached newer state and edits a previous visit could not send. */
export function recoverState(
    projectId: string,
    server: GraphSnapshot,
    serverUpdatedAt: number
): { base: GraphSnapshot; state: GraphSnapshot } {
    const cached = confirmed.get(projectId);
    const newer = cached && cached.updatedAt > serverUpdatedAt ? cached : null;
    const base = newer?.state ?? server;
    const baseTime = newer?.updatedAt ?? serverUpdatedAt;
    try {
        const raw = localStorage.getItem(backupKey(projectId));
        if (raw) {
            const { at, changes } = JSON.parse(raw) as { at: number; changes: ProjectChanges };
            if (at > baseTime) return { base, state: apply(base, changes) };
            localStorage.removeItem(backupKey(projectId));
        }
    } catch {
        // Unreadable backup: fall back to the server copy
    }
    return { base, state: base };
}

/**
 * Saves the difference between what is on screen and what the server confirmed.
 * Because every attempt recomputes that difference, retries, undo and edits made
 * during a save need no special handling and cannot be lost or applied twice.
 */
export function useAutosave(projectId: string | undefined, current: GraphSnapshot, enabled: boolean) {
    const [status, setStatus] = useState<SaveStatus>(projectId ? 'saved' : 'local');
    const base = useRef<GraphSnapshot>(current);
    const latest = useRef<GraphSnapshot>(current);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const inFlight = useRef(false);
    const failures = useRef(0);
    const mounted = useRef(true);

    const setBase = useCallback((state: GraphSnapshot) => {
        base.current = state;
    }, []);

    const save = useCallback(
        async (leaving = false): Promise<void> => {
            if (!projectId || (inFlight.current && !leaving)) return;
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
            const target = latest.current;
            const changes = diff(base.current, target);
            if (!changes) {
                writeBackup(projectId, null);
                setStatus('saved');
                return;
            }

            const body = JSON.stringify(changes);
            writeBackup(projectId, changes);
            inFlight.current = true;
            setStatus('saving');
            let retry = false;
            try {
                const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/state`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body,
                    keepalive: leaving && body.length < KEEPALIVE_LIMIT,
                });
                if (res.ok) {
                    const { updatedAt } = (await res.json()) as { updatedAt: number };
                    base.current = target;
                    confirmed.set(projectId, { state: target, updatedAt });
                    failures.current = 0;
                    const more = diff(target, latest.current);
                    writeBackup(projectId, more);
                    setStatus(more ? 'saving' : 'saved');
                    retry = more !== null;
                } else if (res.status === 401) {
                    setStatus('signed-out');
                } else if (res.status < 500) {
                    setStatus('error');
                } else {
                    failures.current++;
                    setStatus('error');
                    retry = true;
                }
            } catch {
                failures.current++;
                setStatus('offline');
                retry = true;
            } finally {
                inFlight.current = false;
            }
            // After unmount the backup takes over, so an old page can never overwrite a newer one
            if (retry && mounted.current) {
                const wait = failures.current
                    ? RETRY_MS[Math.min(failures.current - 1, RETRY_MS.length - 1)]
                    : DEBOUNCE_MS;
                timer.current = setTimeout(() => void saveRef.current(), wait);
            }
        },
        [projectId]
    );
    const saveRef = useRef(save);
    useEffect(() => {
        saveRef.current = save;
    }, [save]);

    // Any change: remember it at once, send it shortly after typing pauses
    useEffect(() => {
        latest.current = current;
        if (!projectId || !enabled) return;
        const changes = diff(base.current, current);
        if (!changes) return;
        writeBackup(projectId, changes);
        if (inFlight.current) return; // the running save reschedules itself
        setStatus((s) => (s === 'offline' || s === 'signed-out' ? s : 'saving'));
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => void saveRef.current(), DEBOUNCE_MS);
    }, [current, projectId, enabled]);

    // Send what is left when the tab is hidden, closed, or navigated away from
    useEffect(() => {
        if (!projectId) return;
        mounted.current = true;
        const flush = () => {
            if (!diff(base.current, latest.current)) return;
            const sent = saveRef.current(true).finally(() => {
                if (lastFlush === sent) lastFlush = null;
            });
            lastFlush = sent;
        };
        const onHide = () => {
            if (document.visibilityState === 'hidden') flush();
        };
        const onOnline = () => {
            failures.current = 0;
            void saveRef.current();
        };
        window.addEventListener('pagehide', flush);
        document.addEventListener('visibilitychange', onHide);
        window.addEventListener('online', onOnline);
        return () => {
            mounted.current = false;
            window.removeEventListener('pagehide', flush);
            document.removeEventListener('visibilitychange', onHide);
            window.removeEventListener('online', onOnline);
            if (timer.current) clearTimeout(timer.current);
            flush();
        };
    }, [projectId]);

    return { status, retry: () => void save(), setBase };
}

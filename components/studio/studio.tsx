'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import {
    Check, ChevronDown, ChevronsDown, ChevronsUp, ChevronUp, Download, Ellipsis, Home, Maximize2, Minimize2, Minus, Plus,
    Redo2, Share2, Undo2, X,
} from 'lucide-react';
import { MobileNav, Sidebar } from '@/components/dashboard/sidebar';
import { GraphCanvas } from '@/components/graph/graph-canvas';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/panelo-ui/ui/dropdown-menu';
import { ExpressionPanel } from '@/components/studio/expression-panel';
import { ProjectTitle } from '@/components/studio/project-title';
import { SaveAsProject } from '@/components/studio/save-as-project';
import { SaveIndicator } from '@/components/studio/save-indicator';
import { DEFAULT_VIEWPORT, useGraph, type Viewport } from '@/hooks/use-graph';
import { encodeGraphState } from '@/lib/graph-share';
import { cn } from '@/lib/utils';

const VIEWS: { label: string; vp: Viewport }[] = [
    { label: 'Standard, −10 to 10', vp: DEFAULT_VIEWPORT },
    { label: 'Close up, −2.5 to 2.5', vp: { xMin: -2.5, xMax: 2.5, yMin: -2.5, yMax: 2.5 } },
    { label: 'Trigonometry, −2π to 2π', vp: { xMin: -6.5, xMax: 6.5, yMin: -4, yMax: 4 } },
    { label: 'Wide, −50 to 50', vp: { xMin: -50, xMax: 50, yMin: -50, yMax: 50 } },
];

const iconButton =
    'grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-[#374151] hover:bg-[#eef1f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] disabled:cursor-default disabled:text-[#a3abba] disabled:hover:bg-transparent';
const textButton =
    'inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] focus-visible:ring-offset-1';

const isTyping = (target: EventTarget | null) =>
    target instanceof HTMLInputElement ? target.type === 'text' : target instanceof HTMLTextAreaElement;

async function copyText(text: string): Promise<boolean> {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        return false;
    }
}

function ZoomControls() {
    const { zoom, setViewport, isFullscreen, toggleFullscreen } = useGraph();
    const button = cn(iconButton, 'size-11 rounded-none first:rounded-t-lg last:rounded-b-lg [@container(max-height:330px)]:rounded-none');
    return (
        <div
            role="group"
            aria-label="View controls"
            className="absolute right-3 bottom-3 flex flex-col divide-y divide-[#e5e8ef] rounded-lg border border-[#c3cad8] bg-white shadow-sm [@container(max-height:330px)]:flex-row [@container(max-height:330px)]:divide-x [@container(max-height:330px)]:divide-y-0"
        >
            <button type="button" aria-label="Zoom in" title="Zoom in (+)" className={button} onClick={() => zoom(0.7)}>
                <Plus className="size-5" aria-hidden="true" />
            </button>
            <button type="button" aria-label="Zoom out" title="Zoom out (−)" className={button} onClick={() => zoom(1 / 0.7)}>
                <Minus className="size-5" aria-hidden="true" />
            </button>
            <button type="button" aria-label="Reset view" title="Reset view (0)" className={button} onClick={() => setViewport({ ...DEFAULT_VIEWPORT })}>
                <Home className="size-[18px]" aria-hidden="true" />
            </button>
            <button
                type="button"
                aria-label={isFullscreen ? 'Show the expression panel' : 'Graph only'}
                title={isFullscreen ? 'Show expressions (F)' : 'Graph only (F)'}
                className={button}
                onClick={toggleFullscreen}
            >
                {isFullscreen ? (
                    <Minimize2 className="size-[18px]" aria-hidden="true" />
                ) : (
                    <Maximize2 className="size-[18px]" aria-hidden="true" />
                )}
            </button>
        </div>
    );
}

/**
 * The graphing workspace. Wide screens put expressions beside the graph; upright
 * phones and tablets put them underneath, so both are always visible together.
 */
export function Studio() {
    const {
        projectId, projectName, equations, params, viewportRef, setViewport, undo, redo, canUndo,
        canRedo, isFullscreen, setIsFullscreen, toggleFullscreen, brokenLink, hasEarlierGraph,
        openEarlierGraph, forgetEarlierGraph,
    } = useGraph();
    const graphRef = useRef<HTMLDivElement>(null);
    const [keypadOpen, setKeypadOpen] = useState(false);
    const [expanded, setExpanded] = useState(true);
    const [shared, setShared] = useState<{ url: string; copied: boolean } | null>(null);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            // Autofill sends keydown events that have no key, whatever the types say
            const key = (e.key as string | undefined)?.toLowerCase();
            const command = e.ctrlKey || e.metaKey;
            if (command && key === 'z') {
                // React owns these inputs, so the browser's own undo would do nothing useful
                e.preventDefault();
                if (e.shiftKey) redo();
                else undo();
            } else if (command && key === 'y') {
                e.preventDefault();
                redo();
            } else if (e.key === 'Escape' && isFullscreen) {
                setIsFullscreen(false);
            } else if (!command && !e.altKey && key === 'f' && !isTyping(e.target)) {
                e.preventDefault();
                toggleFullscreen();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [undo, redo, isFullscreen, setIsFullscreen, toggleFullscreen]);

    const share = async () => {
        const token = await encodeGraphState(equations, viewportRef.current, params);
        const url = `${window.location.origin}/calculator?s=${encodeURIComponent(token)}`;
        // Phones have a share sheet people already know; elsewhere copy the link
        if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
            try {
                await navigator.share({ title: projectName ?? 'EigenPlot graph', url });
                return;
            } catch (err) {
                if (err instanceof DOMException && err.name === 'AbortError') return;
            }
        }
        const copied = await copyText(url);
        setShared({ url, copied });
        if (copied) setTimeout(() => setShared(null), 2500);
    };

    const exportImage = () => {
        const layers = graphRef.current?.querySelectorAll('canvas');
        if (!layers?.length) return;
        const image = document.createElement('canvas');
        image.width = layers[0].width;
        image.height = layers[0].height;
        layers.forEach((layer) => image.getContext('2d')?.drawImage(layer, 0, 0));
        image.toBlob((blob) => {
            if (!blob) return;
            const link = document.createElement('a');
            const name = (projectName ?? 'graph').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
            link.download = `${name || 'graph'}.png`;
            link.href = URL.createObjectURL(blob);
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }, 'image/png');
    };

    const primary = cn(textButton, 'bg-[#0a0a0a] text-white hover:bg-[#3b588c]');

    return (
        <div className="flex h-dvh w-full overflow-hidden bg-white text-[#0a0a0a]">
            {!isFullscreen && <Sidebar compact />}
            <div className="flex min-w-0 flex-1 flex-col">
                {!isFullscreen && (
                    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-[#e5e8ef] px-1.5 sm:px-3 [@media(max-height:460px)]:h-12">
                        <MobileNav />
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                            {projectId ? (
                                <>
                                    <ProjectTitle projectId={projectId} initialName={projectName ?? 'Untitled graph'} />
                                    <SaveIndicator />
                                </>
                            ) : (
                                <h1 className="truncate px-2 text-[15px] font-semibold">Calculator</h1>
                            )}
                        </div>
                        <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo} className={iconButton}>
                            <Undo2 className="size-[18px]" aria-hidden="true" />
                        </button>
                        <button type="button" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={redo} className={cn(iconButton, 'max-[400px]:hidden')}>
                            <Redo2 className="size-[18px]" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => void share()}
                            className={
                                projectId
                                    ? primary
                                    : cn(textButton, 'text-[#374151] hover:bg-[#eef1f6] max-sm:hidden')
                            }
                        >
                            {shared?.copied ? (
                                <Check className="size-[18px]" aria-hidden="true" />
                            ) : (
                                <Share2 className="size-[18px]" aria-hidden="true" />
                            )}
                            <span className={projectId ? 'max-sm:sr-only' : undefined}>
                                {shared?.copied ? 'Link copied' : 'Share'}
                            </span>
                        </button>
                        {!projectId && <SaveAsProject className={primary} />}
                        <DropdownMenu>
                            <DropdownMenuTrigger aria-label="More options" className={iconButton}>
                                <Ellipsis className="size-5" aria-hidden="true" />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-64">
                                <DropdownMenuItem className="min-h-11" onClick={exportImage}>
                                    <Download aria-hidden="true" /> Download image
                                </DropdownMenuItem>
                                <DropdownMenuItem className="min-h-11" onClick={() => void share()}>
                                    <Share2 aria-hidden="true" /> Share link
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuLabel className="text-xs text-[#4b5563]">Go to view</DropdownMenuLabel>
                                {VIEWS.map((view) => (
                                    <DropdownMenuItem key={view.label} className="min-h-11" onClick={() => setViewport({ ...view.vp })}>
                                        {view.label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </header>
                )}
                {brokenLink && (
                    <p role="alert" className="border-b border-[#f0c4bf] bg-[#fdf3f2] px-4 py-2.5 text-sm text-[#8f1d14]">
                        This share link is incomplete or damaged. Ask for it to be sent again.
                    </p>
                )}
                {hasEarlierGraph && !isFullscreen && (
                    <div role="status" className="flex items-center gap-1 border-b border-[#e5e8ef] bg-[#f5f8fe] py-1 pr-1.5 pl-4 text-sm">
                        <span className="min-w-0 flex-1">Your earlier graph is kept.</span>
                        <button type="button" onClick={openEarlierGraph} className={cn(textButton, 'text-[#2f5fb3] underline underline-offset-2')}>
                            Switch to it
                        </button>
                        <button type="button" aria-label="Discard the earlier graph" onClick={forgetEarlierGraph} className={iconButton}>
                            <X className="size-[18px]" aria-hidden="true" />
                        </button>
                    </div>
                )}
                {shared && !shared.copied && (
                    <div className="flex items-center gap-2 border-b border-[#e5e8ef] bg-[#f7f9fc] p-2 text-sm">
                        <label htmlFor="share-link" className="shrink-0 pl-1">Copy this link:</label>
                        <input
                            id="share-link"
                            readOnly
                            autoFocus
                            value={shared.url}
                            onFocus={(e) => e.target.select()}
                            className="h-10 min-w-0 flex-1 rounded-lg border border-[#c3cad8] bg-white px-2"
                        />
                        <button type="button" onClick={() => setShared(null)} className={textButton}>Done</button>
                    </div>
                )}

                <main className="flex min-h-0 flex-1 flex-col-reverse [container-type:size] landscape:flex-row lg:flex-row">
                    {!isFullscreen && (
                        <StudioPanel expanded={expanded} setExpanded={setExpanded} keypadOpen={keypadOpen}>
                            <ExpressionPanel
                                keypadOpen={keypadOpen}
                                setKeypadOpen={(open) => {
                                    setKeypadOpen(open);
                                    if (open) setExpanded(true);
                                }}
                            />
                        </StudioPanel>
                    )}
                    <div ref={graphRef} className="relative min-h-0 min-w-0 flex-1 [container-type:size]">
                        <GraphCanvas />
                        <ZoomControls />
                    </div>
                </main>
            </div>
        </div>
    );
}

const BAR = 44;
/** The graph always keeps at least this much height above the panel. */
const MIN_GRAPH = 96;
const TALLEST = '100dvh';

/**
 * Holds the expressions. On upright phones and tablets it sits under the graph and can be
 * dragged taller or shorter by its top bar. Only the list changes size: the keypad keeps
 * its own height, so it can never squeeze out the line being typed.
 */
function StudioPanel({
    expanded,
    setExpanded,
    keypadOpen,
    children,
}: {
    expanded: boolean;
    setExpanded: (expanded: boolean) => void;
    keypadOpen: boolean;
    children: ReactNode;
}) {
    const panelRef = useRef<HTMLDivElement>(null);
    // Chosen list heights, remembered separately with and without the keypad
    const [chosen, setChosen] = useState<{ keypad?: string; plain?: string }>({});
    const mode = keypadOpen ? 'keypad' : 'plain';
    const list = chosen[mode] ?? (keypadOpen ? 'max(108px, 26dvh - 60px)' : '46dvh - 120px');
    const tall = expanded && chosen[mode] === TALLEST;

    const drag = useRef<{ y: number; height: number; list: number; moved: boolean } | null>(null);
    const swallowClick = useRef(false);

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        swallowClick.current = false;
        if (e.button !== 0 || !panelRef.current) return;
        drag.current = { y: e.clientY, height: panelRef.current.offsetHeight, list: Infinity, moved: false };
    };

    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        const panel = panelRef.current;
        if (!d || !panel?.parentElement) return;
        const up = d.y - e.clientY;
        if (!d.moved) {
            if (Math.abs(up) < 6) return;
            d.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            setExpanded(true);
        }
        const footer = parseFloat(panel.style.getPropertyValue('--footer')) || 0;
        const room = panel.parentElement.clientHeight - BAR - footer;
        d.list = Math.min(d.height + up - BAR - footer, room - MIN_GRAPH);
        setChosen((c) => ({ ...c, [mode]: `${Math.max(0, Math.round(d.list))}px` }));
    };

    const onPointerEnd = () => {
        const d = drag.current;
        drag.current = null;
        if (!d?.moved) return;
        swallowClick.current = true;
        // Pulled down past the list: put it away, and open at the usual height next time
        if (d.list < 24) {
            setExpanded(false);
            setChosen((c) => ({ ...c, [mode]: undefined }));
        }
    };

    return (
        <div
            ref={panelRef}
            style={{ '--list': list } as CSSProperties}
            className={cn(
                'relative flex min-h-0 shrink-0 flex-col border-[#c3cad8] max-lg:portrait:border-t',
                'landscape:w-[min(46%,340px)] landscape:border-r lg:w-[340px]! lg:border-r xl:w-[380px]!'
            )}
        >
            <div
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                onClickCapture={(e) => {
                    if (!swallowClick.current) return;
                    swallowClick.current = false;
                    e.preventDefault();
                    e.stopPropagation();
                }}
                className="relative flex h-11 w-full shrink-0 cursor-row-resize touch-none items-stretch bg-white pl-11 text-[#374151] select-none landscape:hidden lg:hidden"
            >
                <span aria-hidden="true" className="pointer-events-none absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-[#aab3c5]" />
                <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls="expression-panel"
                    onClick={() => setExpanded(!expanded)}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 pt-1.5 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b588c]"
                >
                    {expanded ? (
                        <ChevronDown className="size-4" aria-hidden="true" />
                    ) : (
                        <ChevronUp className="size-4" aria-hidden="true" />
                    )}
                    {expanded ? 'Hide expressions' : 'Show expressions'}
                </button>
                <button
                    type="button"
                    aria-label={tall ? 'Make the list shorter' : 'Make the list taller'}
                    onClick={() => {
                        setExpanded(true);
                        setChosen((c) => ({ ...c, [mode]: tall ? undefined : TALLEST }));
                    }}
                    className="grid w-11 cursor-pointer place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#3b588c]"
                >
                    {tall ? (
                        <ChevronsDown className="size-5" aria-hidden="true" />
                    ) : (
                        <ChevronsUp className="size-5" aria-hidden="true" />
                    )}
                </button>
            </div>
            <div
                id="expression-panel"
                className={cn('min-h-0 flex-1', !expanded && 'max-lg:portrait:hidden')}
            >
                {children}
            </div>
        </div>
    );
}

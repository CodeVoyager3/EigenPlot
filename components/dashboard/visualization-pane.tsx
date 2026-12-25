'use client';

import { useEffect, useRef, useState } from 'react';
import {
    Check,
    Download,
    Home,
    Maximize2,
    Minimize2,
    Minus,
    Plus,
    Share2,
    Sun,
    Moon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GraphCanvas } from '@/components/graph/graph-canvas';
import { useTheme } from 'next-themes';
import { useGraph, type Viewport } from '@/hooks/use-graph';
import { encodeGraphState } from '@/lib/graph-share';
import { cn } from '@/lib/utils';

const VIEWPORT_PRESETS: { label: string; vp: Viewport }[] = [
    { label: '10×10', vp: { xMin: -10, xMax: 10, yMin: -10, yMax: 10 } },
    { label: 'Trig 2π', vp: { xMin: -6.5, xMax: 6.5, yMin: -4, yMax: 4 } },
    { label: 'Unit', vp: { xMin: -2.5, xMax: 2.5, yMin: -2.5, yMax: 2.5 } },
    { label: '50×50', vp: { xMin: -50, xMax: 50, yMin: -50, yMax: 50 } },
];

export function VisualizationPane() {
    const { setTheme, theme, resolvedTheme } = useTheme();
    const {
        equations,
        viewport,
        isFullscreen,
        setIsFullscreen,
        toggleFullscreen,
        zoom,
        setViewport,
    } = useGraph();
    const canvasWrapperRef = useRef<HTMLDivElement>(null);
    const [copied, setCopied] = useState(false);

    const activeTheme = resolvedTheme ?? theme;

    // Keyboard shortcut: 'F' toggles fullscreen when not typing; 'Escape' exits fullscreen
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const isTyping =
                target?.tagName === 'INPUT' ||
                target?.tagName === 'TEXTAREA' ||
                target?.isContentEditable;

            if (e.key === 'Escape' && isFullscreen) {
                setIsFullscreen(false);
            } else if (!isTyping && (e.key === 'f' || e.key === 'F') && !e.metaKey && !e.ctrlKey) {
                e.preventDefault();
                toggleFullscreen();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isFullscreen, setIsFullscreen, toggleFullscreen]);

    const handleZoomIn = () => zoom(0.8);
    const handleZoomOut = () => zoom(1.25);
    const handleReset = () => setViewport({ xMin: -10, xMax: 10, yMin: -10, yMax: 10 });

    const handleShare = async () => {
        try {
            const token = await encodeGraphState(equations, viewport);
            const shareUrl = `${window.location.origin}/calculator?s=${encodeURIComponent(token)}`;

            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(shareUrl);
            } else {
                const input = document.createElement('input');
                input.value = shareUrl;
                document.body.appendChild(input);
                input.select();
                document.execCommand('copy');
                document.body.removeChild(input);
            }

            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Failed to copy share URL:', err);
        }
    };

    const handleExportPng = () => {
        const sourceCanvas = canvasWrapperRef.current?.querySelector('canvas');
        if (!sourceCanvas) return;

        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = sourceCanvas.width;
        exportCanvas.height = sourceCanvas.height;

        const ctx = exportCanvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = activeTheme === 'dark' ? '#09090b' : '#ffffff';
        ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        ctx.drawImage(sourceCanvas, 0, 0);

        const dataUrl = exportCanvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `eigenplot-${new Date().toISOString().slice(0, 10)}.png`;
        link.href = dataUrl;
        link.click();
    };

    return (
        <div className="relative flex h-full flex-1 flex-col bg-background">
            {/* Top Bar (shown in normal mode; in fullscreen, floating controls appear inside the canvas) */}
            {!isFullscreen && (
                <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--hairline)] px-5 gap-3">
                    {/* Viewport Presets & Live Bounds */}
                    <div className="hidden items-center gap-1.5 lg:flex">
                        {VIEWPORT_PRESETS.map((preset) => (
                            <button
                                key={preset.label}
                                type="button"
                                onClick={() => setViewport(preset.vp)}
                                className="cursor-pointer rounded-lg border border-border/70 bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                                {preset.label}
                            </button>
                        ))}
                        <span className="ml-2 font-mono text-[11px] tabular-nums text-muted-foreground">
                            [{viewport.xMin.toFixed(1)}, {viewport.xMax.toFixed(1)}] × [
                            {viewport.yMin.toFixed(1)}, {viewport.yMax.toFixed(1)}]
                        </span>
                    </div>

                    <div className="ml-auto flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void handleShare()}
                            className="h-9 cursor-pointer gap-2"
                        >
                            {copied ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                            ) : (
                                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span className="text-xs font-medium">
                                {copied ? 'Copied!' : 'Share'}
                            </span>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleExportPng}
                            className="h-9 cursor-pointer gap-2"
                        >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="text-xs font-medium">Export</span>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={toggleFullscreen}
                            aria-label="Enter fullscreen graph"
                            title="Fullscreen graph (F)"
                            className="h-9 cursor-pointer gap-1.5"
                        >
                            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden text-xs font-medium sm:inline">Fullscreen</span>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="h-9 w-9 cursor-pointer"
                            onClick={() => setTheme(activeTheme === 'dark' ? 'light' : 'dark')}
                        >
                            <Sun className="h-4 w-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                            <Moon className="absolute h-4 w-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                            <span className="sr-only">Toggle theme</span>
                        </Button>
                    </div>
                </div>
            )}

            {/* Main Graph Area */}
            <div className={cn('flex-1 overflow-hidden', isFullscreen ? 'p-0' : 'p-4 sm:p-5')}>
                <div
                    className={cn(
                        'relative flex h-full w-full flex-col overflow-hidden bg-white dark:bg-card/20',
                        isFullscreen
                            ? 'rounded-none border-0'
                            : 'rounded-2xl border border-border/80 shadow-xs'
                    )}
                >
                    {/* Top Left Overlay Badge */}
                    <div className="pointer-events-none absolute top-4 left-4 right-4 z-10 flex items-center justify-between">
                        <span className="rounded-full border border-border/70 bg-background/80 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur-md">
                            Graph View {isFullscreen ? '· Fullscreen (Esc to exit)' : ''}
                        </span>

                        {isFullscreen && (
                            <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-border/80 bg-background/90 p-1.5 shadow-md backdrop-blur-md">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => void handleShare()}
                                    className="h-8 cursor-pointer gap-1.5 text-xs"
                                >
                                    {copied ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                                    ) : (
                                        <Share2 className="h-3.5 w-3.5" />
                                    )}
                                    <span>{copied ? 'Copied!' : 'Share'}</span>
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={handleExportPng}
                                    className="h-8 cursor-pointer gap-1.5 text-xs"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>Export</span>
                                </Button>
                                <Button
                                    type="button"
                                    variant="default"
                                    size="sm"
                                    onClick={() => setIsFullscreen(false)}
                                    className="h-8 cursor-pointer gap-1.5 text-xs"
                                >
                                    <Minimize2 className="h-3.5 w-3.5" />
                                    <span>Exit Fullscreen</span>
                                </Button>
                            </div>
                        )}
                    </div>

                    {/* Canvas Container */}
                    <div ref={canvasWrapperRef} className="relative flex-1">
                        <GraphCanvas theme={activeTheme} />

                        {/* Right Side Zoom Controls */}
                        <div className="absolute right-5 top-1/2 -translate-y-1/2 flex flex-col gap-2">
                            <div className="flex flex-col gap-1 rounded-xl border border-border/80 bg-background/90 p-1 shadow-md backdrop-blur-md">
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Zoom in"
                                    className="h-8 w-8 cursor-pointer rounded-lg text-muted-foreground hover:text-foreground"
                                    onClick={handleZoomIn}
                                >
                                    <Plus className="h-4 w-4" />
                                </Button>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Zoom out"
                                    className="h-8 w-8 cursor-pointer rounded-lg text-muted-foreground hover:text-foreground"
                                    onClick={handleZoomOut}
                                >
                                    <Minus className="h-4 w-4" />
                                </Button>
                                <div className="my-0.5 h-px w-full bg-border/70" />
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Reset viewport"
                                    className="h-8 w-8 cursor-pointer rounded-lg text-muted-foreground hover:text-foreground"
                                    onClick={handleReset}
                                >
                                    <Home className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Hint */}
                    <div className="pointer-events-none absolute bottom-3 left-0 right-0 text-center opacity-55">
                        <span className="text-[10px] text-muted-foreground">
                            Drag to pan · Scroll to zoom · Click dots to pin coordinates
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

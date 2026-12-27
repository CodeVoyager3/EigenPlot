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
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GraphCanvas } from '@/components/graph/graph-canvas';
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
    const {
        equations,
        viewport,
        isFullscreen,
        setIsFullscreen,
        toggleFullscreen,
        mobileTab,
        setMobileTab,
        zoom,
        setViewport,
    } = useGraph();
    const canvasWrapperRef = useRef<HTMLDivElement>(null);
    const [copied, setCopied] = useState(false);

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

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        ctx.drawImage(sourceCanvas, 0, 0);

        const dataUrl = exportCanvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.download = `eigenplot-${new Date().toISOString().slice(0, 10)}.png`;
        link.href = dataUrl;
        link.click();
    };

    return (
        <div
            className={cn(
                'relative min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white lg:flex lg:h-full',
                !isFullscreen && mobileTab === 'expressions' ? 'hidden lg:flex' : 'flex'
            )}
        >
            {/* Mobile Graph / Expressions Switcher (< lg) */}
            {!isFullscreen && (
                <div className="flex shrink-0 items-center justify-center border-b border-[#e5e8ef] bg-white px-3 py-2 lg:hidden">
                    <div
                        role="tablist"
                        aria-label="Studio view"
                        className="grid w-full max-w-xs grid-cols-2 rounded-full border border-[#e5e8ef] bg-[#f7f9fc] p-1"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mobileTab === 'expressions'}
                            onClick={() => setMobileTab('expressions')}
                            className="h-8 rounded-full text-xs font-medium text-[#4b5563]"
                        >
                            Expressions ({equations.length})
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={mobileTab === 'graph'}
                            onClick={() => setMobileTab('graph')}
                            className="h-8 rounded-full bg-[#0a0a0a] text-xs font-medium text-white"
                        >
                            Graph
                        </button>
                    </div>
                </div>
            )}

            {/* Top Bar (shown in normal mode; in fullscreen, floating controls appear inside the canvas) */}
            {!isFullscreen && (
                <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[#e5e8ef] bg-white px-3 sm:h-14 sm:gap-3 sm:px-5">
                    {/* Viewport Presets & Live Bounds */}
                    <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto">
                        {VIEWPORT_PRESETS.map((preset) => (
                            <button
                                key={preset.label}
                                type="button"
                                onClick={() => setViewport(preset.vp)}
                                className="shrink-0 cursor-pointer rounded-full border border-[#e5e8ef] bg-[#f7f9fc] px-2.5 py-1 text-[11px] font-medium text-[#4b5563] transition-colors hover:border-[#3b588c] hover:bg-[#eef4fc] hover:text-[#0a0a0a] sm:px-3 sm:text-xs"
                            >
                                {preset.label}
                            </button>
                        ))}
                        <span className="ml-2 hidden truncate font-mono text-[11px] tabular-nums text-[#8a94a6] xl:inline">
                            [{viewport.xMin.toFixed(1)}, {viewport.xMax.toFixed(1)}] × [
                            {viewport.yMin.toFixed(1)}, {viewport.yMax.toFixed(1)}]
                        </span>
                    </div>

                    <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={copied ? 'Share link copied' : 'Copy share link'}
                            onClick={() => void handleShare()}
                            className="h-8 cursor-pointer gap-1.5 rounded-full border-[#e5e8ef] bg-white px-2.5 text-xs font-medium text-[#0a0a0a] hover:border-[#3b588c] hover:bg-[#eef4fc] sm:px-3.5"
                        >
                            {copied ? (
                                <Check className="h-3.5 w-3.5 text-[#3b588c]" aria-hidden="true" />
                            ) : (
                                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span className="hidden sm:inline">{copied ? 'Copied!' : 'Share'}</span>
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label="Export graph as PNG"
                            onClick={handleExportPng}
                            className="h-8 cursor-pointer gap-1.5 rounded-full border-[#e5e8ef] bg-white px-2.5 text-xs font-medium text-[#0a0a0a] hover:border-[#3b588c] hover:bg-[#eef4fc] sm:px-3.5"
                        >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Export</span>
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={toggleFullscreen}
                            aria-label="Enter fullscreen graph"
                            title="Fullscreen graph (F)"
                            className="h-8 cursor-pointer gap-1.5 rounded-full bg-[#0a0a0a] px-2.5 text-xs font-medium text-white hover:bg-[#3b588c] sm:px-3.5"
                        >
                            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">Fullscreen</span>
                        </Button>
                    </div>
                </div>
            )}

            {/* Main Graph Area */}
            <div className={cn('flex-1 overflow-hidden bg-[#fafbfd]', isFullscreen ? 'p-0' : 'p-4 sm:p-5')}>
                <div
                    className={cn(
                        'relative flex h-full w-full flex-col overflow-hidden bg-white',
                        isFullscreen
                            ? 'rounded-none border-0'
                            : 'rounded-lg border border-[#e5e8ef]'
                    )}
                >
                    {/* Top Left Overlay Badge */}
                    <div className="pointer-events-none absolute top-4 left-4 right-4 z-10 flex items-center justify-between">
                        <span className="rounded-full border border-[#e5e8ef] bg-white/90 px-3 py-1 font-mono text-[11px] font-medium text-[#4b5563] backdrop-blur-md">
                            Graph View {isFullscreen ? '· Fullscreen (Esc to exit)' : ''}
                        </span>

                        {isFullscreen && (
                            <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-[#e5e8ef] bg-white/95 p-1 shadow-sm backdrop-blur-md">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => void handleShare()}
                                    className="h-7 cursor-pointer gap-1.5 rounded-full px-3 text-xs text-[#0a0a0a] hover:bg-[#f7f9fc]"
                                >
                                    {copied ? (
                                        <Check className="h-3.5 w-3.5 text-[#3b588c]" />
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
                                    className="h-7 cursor-pointer gap-1.5 rounded-full px-3 text-xs text-[#0a0a0a] hover:bg-[#f7f9fc]"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>Export</span>
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => setIsFullscreen(false)}
                                    className="h-7 cursor-pointer gap-1.5 rounded-full bg-[#0a0a0a] px-3 text-xs text-white hover:bg-[#3b588c]"
                                >
                                    <Minimize2 className="h-3.5 w-3.5" />
                                    <span>Exit Fullscreen</span>
                                </Button>
                            </div>
                        )}
                    </div>

                    {/* Canvas Container */}
                    <div ref={canvasWrapperRef} className="relative min-w-0 flex-1">
                        <GraphCanvas theme="light" />

                        {/* Right Side Zoom Controls */}
                        <div className="absolute right-5 top-1/2 -translate-y-1/2 flex flex-col gap-2">
                            <div className="flex flex-col gap-1 rounded-lg border border-[#e5e8ef] bg-white/95 p-1 shadow-xs backdrop-blur-md">
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Zoom in"
                                    className="h-8 w-8 cursor-pointer rounded-md text-[#4b5563] hover:bg-[#eef4fc] hover:text-[#3b588c]"
                                    onClick={handleZoomIn}
                                >
                                    <Plus className="h-4 w-4" />
                                </Button>
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Zoom out"
                                    className="h-8 w-8 cursor-pointer rounded-md text-[#4b5563] hover:bg-[#eef4fc] hover:text-[#3b588c]"
                                    onClick={handleZoomOut}
                                >
                                    <Minus className="h-4 w-4" />
                                </Button>
                                <div className="my-0.5 h-px w-full bg-[#e5e8ef]" />
                                <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label="Reset viewport"
                                    className="h-8 w-8 cursor-pointer rounded-md text-[#4b5563] hover:bg-[#eef4fc] hover:text-[#3b588c]"
                                    onClick={handleReset}
                                >
                                    <Home className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Bottom Hint */}
                    <div className="pointer-events-none absolute bottom-3 left-0 right-0 px-3 text-center">
                        <span className="font-mono text-[10px] text-[#8a94a6]">
                            <span className="hidden sm:inline">
                                Drag to pan · Scroll to zoom · Click dots to pin coordinates
                            </span>
                            <span className="sm:hidden">
                                Drag to pan · Pinch to zoom · Tap dots to pin
                            </span>
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

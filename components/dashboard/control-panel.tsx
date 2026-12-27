'use client';

import { useRef, useState } from 'react';
import {
    Eye,
    EyeOff,
    Keyboard,
    Loader2,
    Plus,
    Sparkles,
    Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useGraph } from '@/hooks/use-graph';
import { generateEquationsFromPrompt } from '@/app/dashboard/ai-plot-action';
import {
    ScientificKeypad,
    type KeypadToken,
} from '@/components/dashboard/scientific-keypad';
import CountUp from '@/components/CountUp';
import { cn } from '@/lib/utils';

const COLORS = [
    '#3b588c', // hero sky-deep
    '#dd6f86', // hero blossom
    '#4f73b3', // hero sky
    '#0f766e', // teal-700
    '#d97706', // amber-600
    '#7c3aed', // violet-600
];

export function ControlPanel() {
    const {
        equations,
        isFullscreen,
        mobileTab,
        setMobileTab,
        addEquation,
        removeEquation,
        updateEquation,
        updateEquationColor,
        toggleVisibility,
        toggleAllVisibility,
        clearEquations,
    } = useGraph();

    const inputRef = useRef<HTMLInputElement>(null);
    const equationInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

    const [isGenerating, setIsGenerating] = useState(false);
    const [aiSummary, setAiSummary] = useState<string | null>(null);
    const [activeEqId, setActiveEqId] = useState<string | null>(null);
    const [isKeypadOpen, setIsKeypadOpen] = useState(false);

    const cycleColor = (id: string, currentColor: string) => {
        const currentIndex = COLORS.indexOf(currentColor);
        const nextIndex = (currentIndex + 1) % COLORS.length;
        updateEquationColor(id, COLORS[nextIndex]);
    };

    const runPrompt = async (promptText: string) => {
        const trimmed = promptText.trim();
        if (!trimmed || isGenerating) return;

        setIsGenerating(true);
        setAiSummary(null);
        try {
            const result = await generateEquationsFromPrompt(trimmed);
            for (const expr of result.equations) {
                await addEquation(expr);
            }
            if (result.summary) {
                setAiSummary(result.summary);
            }
            if (inputRef.current) {
                inputRef.current.value = '';
            }
        } finally {
            setIsGenerating(false);
        }
    };

    const handleAIPrompt = () => {
        if (inputRef.current && inputRef.current.value.trim()) {
            void runPrompt(inputRef.current.value);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            handleAIPrompt();
        }
    };

    const getEqKey = (eq: { id: string; clientKey?: string }) => eq.clientKey ?? eq.id;

    const getTargetEquation = () => {
        if (activeEqId) {
            const found = equations.find((eq) => getEqKey(eq) === activeEqId || eq.id === activeEqId);
            if (found) return found;
        }
        return equations[0] ?? null;
    };

    const handleKeypadInsert = (token: KeypadToken) => {
        const target = getTargetEquation();
        if (!target) return;

        const key = getEqKey(target);
        const input = equationInputRefs.current[key];
        const current = target.expression;
        const start = input?.selectionStart ?? current.length;
        const end = input?.selectionEnd ?? current.length;

        const nextValue = current.slice(0, start) + token.insert + current.slice(end);
        const nextCursor = start + token.insert.length + (token.cursorOffset ?? 0);

        updateEquation(target.id, nextValue);

        if (input) {
            requestAnimationFrame(() => {
                input.focus();
                input.setSelectionRange(nextCursor, nextCursor);
            });
        }
    };

    const handleKeypadBackspace = () => {
        const target = getTargetEquation();
        if (!target) return;

        const key = getEqKey(target);
        const input = equationInputRefs.current[key];
        const current = target.expression;
        const start = input?.selectionStart ?? current.length;
        const end = input?.selectionEnd ?? current.length;

        let nextValue = current;
        let nextCursor = start;

        if (start !== end) {
            nextValue = current.slice(0, start) + current.slice(end);
            nextCursor = start;
        } else if (start > 0) {
            nextValue = current.slice(0, start - 1) + current.slice(start);
            nextCursor = start - 1;
        } else {
            return;
        }

        updateEquation(target.id, nextValue);

        if (input) {
            requestAnimationFrame(() => {
                input.focus();
                input.setSelectionRange(nextCursor, nextCursor);
            });
        }
    };

    const handleKeypadClear = () => {
        const target = getTargetEquation();
        if (!target) return;

        updateEquation(target.id, '');
        const key = getEqKey(target);
        const input = equationInputRefs.current[key];
        if (input) {
            requestAnimationFrame(() => {
                input.focus();
                input.setSelectionRange(0, 0);
            });
        }
    };

    const toggleKeypad = () => {
        if (!isKeypadOpen && equations.length === 0) {
            addEquation('');
        }
        if (!isKeypadOpen && !activeEqId && equations[0]) {
            setActiveEqId(getEqKey(equations[0]));
        }
        setIsKeypadOpen((prev) => !prev);
    };

    const activeIndex = activeEqId
        ? equations.findIndex((eq) => getEqKey(eq) === activeEqId || eq.id === activeEqId)
        : equations.length > 0
          ? 0
          : null;

    const anyVisible = equations.some((eq) => eq.visible);

    return (
        <aside
            aria-label="Expressions and AI prompt panel"
            aria-hidden={isFullscreen || undefined}
            className={cn(
                'relative z-20 flex min-h-0 shrink-0 flex-col overflow-hidden border-[#e5e8ef] bg-[#fafbfd] transition-all duration-200 ease-out motion-reduce:transition-none lg:h-full lg:border-r',
                isFullscreen
                    ? 'hidden w-0 border-r-0 opacity-0 pointer-events-none lg:flex'
                    : mobileTab === 'expressions'
                      ? 'flex flex-1 w-full lg:flex-none lg:w-[400px]'
                      : 'hidden lg:flex lg:w-[400px]'
            )}
        >
            {/* Mobile Graph / Expressions Switcher (< lg) */}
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
                        className="h-8 rounded-full bg-[#0a0a0a] text-xs font-medium text-white"
                    >
                        Expressions ({equations.length})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mobileTab === 'graph'}
                        onClick={() => setMobileTab('graph')}
                        className="h-8 rounded-full text-xs font-medium text-[#4b5563]"
                    >
                        Graph
                    </button>
                </div>
            </div>

            {/* Attached Header */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#e5e8ef] bg-white px-4">
                <div className="flex items-center gap-2">
                    <h2 className="text-[13.5px] font-medium tracking-tight text-[#0a0a0a]">
                        Expressions
                    </h2>
                    <Badge
                        variant="secondary"
                        className="rounded-full border border-[#e5e8ef] bg-[#f7f9fc] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[#4b5563]"
                    >
                        <CountUp to={equations.length} duration={0.4} trigger="load" />
                    </Badge>
                </div>

                <TooltipProvider>
                    <div className="flex items-center gap-1">
                        {equations.length > 0 && (
                            <>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label={anyVisible ? 'Hide all equations' : 'Show all equations'}
                                            onClick={() => void toggleAllVisibility()}
                                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
                                        >
                                            {anyVisible ? (
                                                <Eye className="h-4 w-4" aria-hidden="true" />
                                            ) : (
                                                <EyeOff className="h-4 w-4" aria-hidden="true" />
                                            )}
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p>{anyVisible ? 'Hide all' : 'Show all'}</p>
                                    </TooltipContent>
                                </Tooltip>

                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Clear all equations"
                                            onClick={() => void clearEquations()}
                                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                                        >
                                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p>Clear all</p>
                                    </TooltipContent>
                                </Tooltip>
                            </>
                        )}

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label="Toggle scientific calculator keypad"
                                    aria-pressed={isKeypadOpen}
                                    onClick={toggleKeypad}
                                    className={cn(
                                        'h-8 w-8 rounded-lg',
                                        isKeypadOpen
                                            ? 'bg-[#eef4fc] text-[#3b588c]'
                                            : 'text-[#6b7280] hover:bg-[#f7f9fc] hover:text-[#0a0a0a]'
                                    )}
                                >
                                    <Keyboard className="h-4 w-4" aria-hidden="true" />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>{isKeypadOpen ? 'Hide keypad' : 'Scientific keypad'}</p>
                            </TooltipContent>
                        </Tooltip>
                    </div>
                </TooltipProvider>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4">
                {/* AI Prompt Section (Attached inside the left dock) */}
                <div className="space-y-2.5 rounded-lg border border-[#e5e8ef] bg-white p-3">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleAIPrompt}
                            disabled={isGenerating}
                            aria-label="Generate plot with AI"
                            className="cursor-pointer text-[#dd6f86] hover:opacity-80 disabled:opacity-50"
                        >
                            {isGenerating ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <Sparkles className="h-4 w-4" aria-hidden="true" />
                            )}
                        </button>
                        <input
                            ref={inputRef}
                            onKeyDown={handleKeyDown}
                            disabled={isGenerating}
                            type="text"
                            placeholder="Ask EigenPlot (e.g. pendulum phase portrait)..."
                            className="h-8 flex-1 border-none bg-transparent text-sm text-[#0a0a0a] placeholder:text-[#8a94a6] focus:outline-none disabled:opacity-60"
                        />
                    </div>

                    {aiSummary && (
                        <div className="rounded-md border border-[#dce3f0] bg-[#eef4fc] px-2.5 py-1.5 text-xs text-[#0a0a0a]">
                            {aiSummary}
                        </div>
                    )}
                </div>

                {/* Equation List */}
                <div className="-mx-2 flex-1 overflow-y-auto px-2 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border">
                    <div className="space-y-2 pb-4">
                        {equations.map((eq, index) => {
                            const rowKey = getEqKey(eq);
                            const isActive = activeEqId === rowKey || activeEqId === eq.id;
                            return (
                            <div
                                key={rowKey}
                                className={cn(
                                    'group relative flex items-center gap-2.5 rounded-lg border bg-white p-3 transition-colors focus-within:border-[#3b588c] focus-within:ring-2 focus-within:ring-[#3b588c]/15',
                                    isActive && isKeypadOpen
                                        ? 'border-[#3b588c] ring-2 ring-[#3b588c]/10'
                                        : 'border-[#e5e8ef] hover:border-[#cfd7e6]'
                                )}
                            >
                                <span className="w-4 shrink-0 text-right font-mono text-[11px] tabular-nums text-[#8a94a6]">
                                    {index + 1}.
                                </span>

                                <input
                                    ref={(el) => {
                                        equationInputRefs.current[rowKey] = el;
                                    }}
                                    type="text"
                                    value={eq.expression}
                                    onFocus={() => {
                                        setActiveEqId(rowKey);
                                        setIsKeypadOpen(true);
                                    }}
                                    onChange={(e) => updateEquation(eq.id, e.target.value)}
                                    placeholder="y = f(x), x²+y²=16..."
                                    className="min-w-0 flex-1 border-none bg-transparent font-mono text-sm text-[#0a0a0a] placeholder:text-[#9ca3af] focus:outline-none"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            addEquation('');
                                        }
                                        if (
                                            e.key === 'Backspace' &&
                                            eq.expression === '' &&
                                            equations.length > 1
                                        ) {
                                            removeEquation(eq.id);
                                        }
                                    }}
                                />

                                <div className="flex shrink-0 items-center gap-1.5">
                                    <button
                                        type="button"
                                        aria-label="Cycle equation color"
                                        className="h-3.5 w-3.5 cursor-pointer rounded-full border border-black/10 transition-transform hover:scale-110"
                                        style={{ backgroundColor: eq.color }}
                                        onClick={() => cycleColor(eq.id, eq.color)}
                                    />

                                    <button
                                        type="button"
                                        aria-label={eq.visible ? 'Hide equation' : 'Show equation'}
                                        onClick={() => toggleVisibility(eq.id)}
                                        className={cn(
                                            'relative h-5 w-9 cursor-pointer rounded-full p-0.5 transition-colors',
                                            eq.visible ? 'bg-[#3b588c]' : 'bg-[#d1d5db]'
                                        )}
                                    >
                                        <div
                                            className={cn(
                                                'h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
                                                eq.visible ? 'translate-x-4' : 'translate-x-0'
                                            )}
                                        />
                                    </button>

                                    <button
                                        type="button"
                                        aria-label="Delete equation"
                                        onClick={() => removeEquation(eq.id)}
                                        className="cursor-pointer p-1 text-[#8a94a6] transition-colors hover:text-[#dc2626]"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                            );
                        })}

                        <div className="flex justify-center pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5 rounded-full border-[#e5e8ef] bg-white px-4 text-xs font-medium text-[#4b5563] hover:border-[#3b588c] hover:bg-[#eef4fc] hover:text-[#0a0a0a]"
                                onClick={() => addEquation('')}
                            >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Add expression</span>
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Scientific Calculator Keypad */}
                <ScientificKeypad
                    isOpen={isKeypadOpen}
                    activeIndex={activeIndex !== null && activeIndex >= 0 ? activeIndex : null}
                    onInsert={handleKeypadInsert}
                    onBackspace={handleKeypadBackspace}
                    onClear={handleKeypadClear}
                    onClose={() => setIsKeypadOpen(false)}
                />
            </div>
        </aside>
    );
}

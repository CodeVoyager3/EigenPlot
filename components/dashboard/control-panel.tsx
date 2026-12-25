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

const QUICK_PROMPTS = [
    { label: 'Damped Envelope', prompt: 'damped harmonic oscillator with envelope' },
    { label: 'Implicit Heart', prompt: 'implicit algebraic heart curve' },
    { label: 'Pendulum RK45', prompt: 'damped pendulum phase portrait' },
    { label: '5-Petal Rose', prompt: '5-petal polar rose curve' },
];

const COLORS = [
    '#2563eb', // blue-600
    '#dc2626', // red-600
    '#16a34a', // green-600
    '#9333ea', // purple-600
    '#ea580c', // orange-600
    '#0891b2', // cyan-600
];

export function ControlPanel() {
    const {
        equations,
        isFullscreen,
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

    const getTargetEquation = () => {
        if (activeEqId) {
            const found = equations.find((eq) => eq.id === activeEqId);
            if (found) return found;
        }
        return equations[0] ?? null;
    };

    const handleKeypadInsert = (token: KeypadToken) => {
        const target = getTargetEquation();
        if (!target) return;

        const input = equationInputRefs.current[target.id];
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

        const input = equationInputRefs.current[target.id];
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
        const input = equationInputRefs.current[target.id];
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
            setActiveEqId(equations[0].id);
        }
        setIsKeypadOpen((prev) => !prev);
    };

    const activeIndex = activeEqId
        ? equations.findIndex((eq) => eq.id === activeEqId)
        : equations.length > 0
          ? 0
          : null;

    const anyVisible = equations.some((eq) => eq.visible);

    return (
        <aside
            aria-label="Expressions and AI prompt panel"
            aria-hidden={isFullscreen || undefined}
            className={cn(
                'relative z-20 flex h-full shrink-0 flex-col overflow-hidden border-r border-border bg-card/50 backdrop-blur-md transition-all duration-200 ease-out motion-reduce:transition-none',
                isFullscreen
                    ? 'w-0 border-r-0 opacity-0 pointer-events-none'
                    : 'w-84 sm:w-96 md:w-[400px]'
            )}
        >
            {/* Attached Header */}
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--hairline)] px-4">
                <div className="flex items-center gap-2">
                    <h2 className="text-[14px] font-semibold tracking-tight text-foreground">
                        Expressions
                    </h2>
                    <Badge variant="secondary" className="rounded-md px-1.5 py-0.5 text-[11px] tabular-nums">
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
                                            ? 'bg-primary/10 text-primary'
                                            : 'text-muted-foreground hover:text-foreground'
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
                <div className="space-y-2.5 rounded-2xl border border-border/70 bg-background/80 p-3 shadow-2xs">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleAIPrompt}
                            disabled={isGenerating}
                            aria-label="Generate plot with AI"
                            className="cursor-pointer text-primary hover:opacity-80 disabled:opacity-50"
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
                            className="h-8 flex-1 border-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none disabled:opacity-60"
                        />
                    </div>

                    {/* Quick Preset Chips */}
                    <div className="flex flex-wrap gap-1.5">
                        {QUICK_PROMPTS.map((preset) => (
                            <button
                                key={preset.label}
                                type="button"
                                disabled={isGenerating}
                                onClick={() => void runPrompt(preset.prompt)}
                                className="cursor-pointer rounded-full border border-border/80 bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                            >
                                {preset.label}
                            </button>
                        ))}
                    </div>

                    {aiSummary && (
                        <div className="rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-1.5 text-xs text-foreground/90">
                            {aiSummary}
                        </div>
                    )}
                </div>

                {/* Equation List */}
                <div className="-mx-2 flex-1 overflow-y-auto px-2 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border">
                    <div className="space-y-2.5 pb-4">
                        {equations.map((eq, index) => (
                            <div
                                key={eq.id}
                                className={cn(
                                    'group relative flex items-center gap-2.5 rounded-xl border bg-background/90 p-3 transition-all hover:shadow-xs focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15',
                                    activeEqId === eq.id && isKeypadOpen
                                        ? 'border-primary/70 ring-2 ring-primary/10'
                                        : 'border-border/80'
                                )}
                            >
                                <span className="w-4 text-right text-xs font-medium tabular-nums text-muted-foreground">
                                    {index + 1}.
                                </span>

                                <input
                                    ref={(el) => {
                                        equationInputRefs.current[eq.id] = el;
                                    }}
                                    type="text"
                                    value={eq.expression}
                                    onFocus={() => {
                                        setActiveEqId(eq.id);
                                        setIsKeypadOpen(true);
                                    }}
                                    onChange={(e) => updateEquation(eq.id, e.target.value)}
                                    placeholder="y = f(x), x²+y²=16, vec(P,Q)..."
                                    className="min-w-0 flex-1 border-none bg-transparent font-mono text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            addEquation('');
                                        }
                                        if (e.key === 'Backspace' && eq.expression === '') {
                                            removeEquation(eq.id);
                                        }
                                    }}
                                />

                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        aria-label="Cycle equation color"
                                        className="h-4 w-4 cursor-pointer rounded-md border border-border/60 shadow-2xs transition-transform hover:scale-110"
                                        style={{ backgroundColor: eq.color }}
                                        onClick={() => cycleColor(eq.id, eq.color)}
                                    />

                                    <button
                                        type="button"
                                        aria-label={eq.visible ? 'Hide equation' : 'Show equation'}
                                        onClick={() => toggleVisibility(eq.id)}
                                        className={cn(
                                            'relative h-5 w-9 cursor-pointer rounded-full p-0.5 transition-colors',
                                            eq.visible ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                                        )}
                                    >
                                        <div
                                            className={cn(
                                                'h-4 w-4 rounded-full bg-white shadow-sm transition-transform',
                                                eq.visible ? 'translate-x-4' : 'translate-x-0'
                                            )}
                                        />
                                    </button>

                                    <button
                                        type="button"
                                        aria-label="Delete equation"
                                        onClick={() => removeEquation(eq.id)}
                                        className="cursor-pointer p-1 text-muted-foreground transition-colors hover:text-destructive"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                        ))}

                        <div className="flex justify-center pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-8 gap-1.5 rounded-full text-xs text-muted-foreground hover:text-foreground"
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

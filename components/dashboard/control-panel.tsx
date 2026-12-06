'use client';

import { useRef, useState } from 'react';
import { Keyboard, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useGraph } from '@/hooks/use-graph';
import { interpretMathPromptAction } from '@/app/dashboard/[projectId]/actions';
import {
    ScientificKeypad,
    type KeypadToken,
} from '@/components/dashboard/scientific-keypad';
import { cn } from '@/lib/utils';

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
        addEquation,
        removeEquation,
        updateEquation,
        updateEquationColor,
        toggleVisibility,
    } = useGraph();

    const aiInputRef = useRef<HTMLInputElement>(null);
    const equationInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

    const [isGenerating, setIsGenerating] = useState(false);
    const [activeEqId, setActiveEqId] = useState<string | null>(null);
    const [isKeypadOpen, setIsKeypadOpen] = useState(false);

    const cycleColor = (id: string, currentColor: string) => {
        const currentIndex = COLORS.indexOf(currentColor);
        const nextIndex = (currentIndex + 1) % COLORS.length;
        updateEquationColor(id, COLORS[nextIndex]);
    };

    const handleAIPrompt = async () => {
        const value = aiInputRef.current?.value.trim();
        if (!value || isGenerating) return;

        setIsGenerating(true);
        try {
            const { expressions } = await interpretMathPromptAction(value);
            for (const expr of expressions) {
                addEquation(expr);
            }
            if (aiInputRef.current) {
                aiInputRef.current.value = '';
            }
        } finally {
            setIsGenerating(false);
        }
    };

    const handleAIKeyDown = (e: React.KeyboardEvent) => {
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

    return (
        <aside className="relative z-20 ml-24 flex h-full w-96 flex-col bg-transparent dark:border-border dark:bg-black/20 md:w-md">
            {/* Header */}
            <div className="flex items-center justify-between p-6 pb-2">
                <div className="w-8" aria-hidden="true" />
                <h2 className="text-center text-lg font-semibold tracking-tight text-gray-900 dark:text-foreground">
                    Expressions
                </h2>
                <TooltipProvider>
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
                </TooltipProvider>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden px-4 pb-4">
                {/* AI Input */}
                <div className="group relative mt-2">
                    <div className="absolute -inset-0.5 rounded-xl bg-linear-to-r from-blue-400 via-purple-400 to-indigo-400 opacity-30 blur-sm transition duration-500 group-hover:opacity-60" />
                    <div className="relative flex items-center rounded-xl border border-blue-100 bg-white p-1 shadow-sm dark:border-white/5 dark:bg-card">
                        <div className="pl-3 pr-2 text-blue-500">
                            {isGenerating ? (
                                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <Sparkles className="h-4 w-4" aria-hidden="true" />
                            )}
                        </div>
                        <input
                            ref={aiInputRef}
                            onKeyDown={handleAIKeyDown}
                            disabled={isGenerating}
                            type="text"
                            placeholder="Ask EigenPlot to plot something..."
                            className="h-10 flex-1 border-none bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none disabled:opacity-60 dark:text-foreground dark:placeholder:text-muted-foreground/70"
                        />
                    </div>
                </div>

                {/* Equation List */}
                <div className="-mx-4 mt-2 flex-1 overflow-y-auto px-4 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-gray-200 dark:scrollbar-thumb-white/10">
                    <div className="space-y-4 pb-6">
                        {equations.map((eq, index) => (
                            <div
                                key={eq.id}
                                className={cn(
                                    'group relative flex items-center gap-3 rounded-xl border bg-white p-4 transition-all hover:shadow-md focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/10 dark:bg-muted/30',
                                    activeEqId === eq.id && isKeypadOpen
                                        ? 'border-blue-500/70 ring-2 ring-blue-500/10'
                                        : 'border-gray-200 dark:border-white/10'
                                )}
                            >
                                <span className="w-4 text-right text-sm font-medium text-gray-400 dark:text-muted-foreground">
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
                                    placeholder="Enter expression..."
                                    className="min-w-0 flex-1 border-none bg-transparent font-mono text-sm text-gray-900 placeholder:text-gray-300 focus:outline-none dark:text-foreground dark:placeholder:text-muted-foreground/30"
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            addEquation('');
                                        }
                                        if (e.key === 'Backspace' && eq.expression === '') {
                                            removeEquation(eq.id);
                                        }
                                    }}
                                />

                                <div className="flex items-center gap-2">
                                    {/* Color Indicator (Click to cycle) */}
                                    <button
                                        type="button"
                                        aria-label="Cycle equation color"
                                        className="h-5 w-5 cursor-pointer rounded-md border border-gray-100 shadow-sm transition-transform hover:scale-110 dark:border-white/10"
                                        style={{ backgroundColor: eq.color }}
                                        onClick={() => cycleColor(eq.id, eq.color)}
                                    />

                                    {/* Visibility Toggle */}
                                    <button
                                        type="button"
                                        aria-label={eq.visible ? 'Hide equation' : 'Show equation'}
                                        onClick={() => toggleVisibility(eq.id)}
                                        className={`relative h-6 w-10 rounded-full p-1 transition-colors ${eq.visible ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-slate-600'}`}
                                    >
                                        <div
                                            className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${eq.visible ? 'translate-x-4' : 'translate-x-0'}`}
                                        />
                                    </button>

                                    {/* Delete Button */}
                                    <button
                                        type="button"
                                        aria-label="Delete equation"
                                        onClick={() => removeEquation(eq.id)}
                                        className="p-1.5 text-gray-400 transition-colors hover:text-red-500"
                                    >
                                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                        ))}

                        {/* Small Plus Button at the end */}
                        <div className="flex justify-center pt-2">
                            <TooltipProvider>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 cursor-pointer rounded-full text-gray-400 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:text-muted-foreground dark:hover:bg-primary/20 dark:hover:text-primary"
                                            onClick={() => addEquation('')}
                                        >
                                            <Plus className="h-5 w-5" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                        <p>Add expression</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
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

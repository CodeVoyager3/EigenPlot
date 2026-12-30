'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Calculator, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { generateEquationsFromPrompt } from '@/app/dashboard/ai-plot-action';
import { ExpressionRow } from '@/components/studio/expression-row';
import { Keypad, type KeypadAction, type KeypadToken } from '@/components/studio/keypad';
import { ParameterSlider } from '@/components/studio/parameter-slider';
import { useGraph } from '@/hooks/use-graph';
import { findParameters } from '@/lib/expression';
import { translateLocally } from '@/lib/math-language';
import { cn } from '@/lib/utils';

const EXAMPLES = [
    'Circle with radius 3 centered at (1, 2)',
    'Decaying sine wave',
    'Polar rose with 5 petals',
    'Pendulum phase portrait',
];

const SLIDER_EXAMPLE = { expression: 'y = a*sin(b*x)', params: { a: 2, b: 1.5 } };

const exampleButton =
    'min-h-10 cursor-pointer rounded-lg border border-[#c3cad8] bg-white px-3 py-2 text-left text-[13px] font-medium text-[#0a0a0a] hover:border-[#3b588c] hover:bg-[#eef4fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]';

const button =
    'inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium text-[#374151] hover:bg-[#e8ecf3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]';

export function ExpressionPanel({
    keypadOpen,
    setKeypadOpen,
}: {
    keypadOpen: boolean;
    setKeypadOpen: (open: boolean) => void;
}) {
    const {
        equations, params, restored, addEquation, addEquations, removeEquation, updateEquation,
        updateEquationColor, toggleVisibility, clearEquations, setParam,
    } = useGraph();

    const [prompt, setPrompt] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [touch, setTouch] = useState(false);
    const inputs = useRef(new Map<string, HTMLInputElement>());
    const focusNext = useRef<string | null>(null);

    useEffect(() => {
        const media = window.matchMedia('(pointer: coarse)');
        const update = () => setTouch(media.matches);
        update();
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    // New rows exist only after React renders them
    useEffect(() => {
        const id = focusNext.current;
        if (!id) return;
        focusNext.current = null;
        inputs.current.get(id)?.focus();
    }, [equations]);

    // The list's height depends on how much the keypad (or the bar in its place) takes up
    const footerRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const footer = footerRef.current;
        const panel = footer?.closest<HTMLElement>('#expression-panel')?.parentElement;
        if (!footer || !panel) return;
        const measure = () => {
            if (footer.offsetHeight) panel.style.setProperty('--footer', `${footer.offsetHeight}px`);
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(footer);
        return () => observer.disconnect();
    }, []);

    // Keep the whole active row in sight, including the message under a mistake
    const listRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const list = listRef.current;
        if (!activeId || !list) return;
        const show = () => inputs.current.get(activeId)?.closest('li')?.scrollIntoView({ block: 'nearest' });
        show();
        const observer = new ResizeObserver(show);
        observer.observe(list);
        return () => observer.disconnect();
    }, [activeId, equations]);

    const letters = useMemo(() => {
        const found = new Set<string>();
        for (const e of equations) for (const p of findParameters(e.expression)) found.add(p);
        return [...found].sort();
    }, [equations]);

    const addRow = () => {
        const blank = equations.find((e) => !e.expression.trim());
        if (blank) {
            inputs.current.get(blank.id)?.focus();
        } else {
            focusNext.current = addEquation('');
        }
    };

    const removeRow = (index: number) => {
        const neighbour = equations[index - 1] ?? equations[index + 1];
        removeEquation(equations[index].id);
        if (neighbour) inputs.current.get(neighbour.id)?.focus();
    };

    const plotWords = async (text: string, replaceId?: string) => {
        const words = text.trim();
        if (!words || busy) return;
        setMessage(null);
        // Most sentences are understood right here, with no network round trip
        let result = translateLocally(words);
        if (!result) {
            setBusy(true);
            try {
                result = await generateEquationsFromPrompt(words);
            } catch {
                result = { equations: [], summary: 'Could not reach the server. Check your connection and try again.' };
            } finally {
                setBusy(false);
            }
        }
        const ok = result.equations.length > 0;
        if (ok) {
            if (replaceId) {
                updateEquation(replaceId, result.equations[0]);
                if (result.equations.length > 1) addEquations(result.equations.slice(1));
            } else {
                addEquations(result.equations);
                setPrompt('');
            }
        }
        setMessage({ text: result.summary, ok });
    };

    const showSliders = () => {
        for (const [letter, value] of Object.entries(SLIDER_EXAMPLE.params)) setParam(letter, value);
        addEquations([SLIDER_EXAMPLE.expression]);
        setMessage({ text: 'Drag the sliders for a and b to change the wave.', ok: true });
    };

    // Arriving from the home page with a description: draw it once the panel is ready
    const plotWordsRef = useRef(plotWords);
    useEffect(() => {
        plotWordsRef.current = plotWords;
    });
    useEffect(() => {
        if (!restored) return;
        const url = new URL(window.location.href);
        const words = url.searchParams.get('q');
        if (!words) return;
        url.searchParams.delete('q');
        window.history.replaceState(null, '', url);
        void plotWordsRef.current(words);
    }, [restored]);

    // ---- keypad: edits the expression that has (or last had) the cursor

    const target = equations.find((e) => e.id === activeId) ?? equations[equations.length - 1];

    const edit = (change: (text: string, start: number, end: number) => [string, number]) => {
        if (!target) return;
        const input = inputs.current.get(target.id);
        const text = target.expression;
        const start = input?.selectionStart ?? text.length;
        const end = input?.selectionEnd ?? text.length;
        const [next, cursor] = change(text, start, end);
        if (next !== text) updateEquation(target.id, next);
        requestAnimationFrame(() => {
            input?.focus();
            input?.setSelectionRange(cursor, cursor);
        });
    };

    const insert = (token: KeypadToken) =>
        edit((text, start, end) => {
            const selected = text.slice(start, end);
            const isCall = token.insert.endsWith('()');
            const piece = isCall ? `${token.insert.slice(0, -1)}${selected})` : token.insert;
            const cursor = start + piece.length - (isCall && !selected ? 1 : 0);
            return [text.slice(0, start) + piece + text.slice(end), cursor];
        });

    const act = (action: KeypadAction) =>
        edit((text, start, end) => {
            if (action === 'left') return [text, Math.max(0, start - 1)];
            if (action === 'right') return [text, Math.min(text.length, end + 1)];
            if (start !== end) return [text.slice(0, start) + text.slice(end), start];
            // Remove "sin()" as one key press, the way it was typed
            const before = text.slice(0, start);
            const call = text[start] === ')' ? /[a-z0-9]+\($/i.exec(before) : null;
            if (call) return [before.slice(0, -call[0].length) + text.slice(start + 1), start - call[0].length];
            return [text.slice(0, Math.max(0, start - 1)) + text.slice(start), Math.max(0, start - 1)];
        });

    const toggleKeypad = () => {
        if (!keypadOpen && equations.length === 0) focusNext.current = addEquation('');
        else if (!keypadOpen && target) inputs.current.get(target.id)?.focus();
        setKeypadOpen(!keypadOpen);
    };

    return (
        <section aria-label="Expressions" className="flex h-full min-h-0 flex-col bg-[#f7f9fc]">
            <div
                ref={listRef}
                className="min-h-0 flex-1 overflow-y-auto overscroll-contain max-lg:portrait:h-[max(56px,min(var(--list),100cqh-140px-var(--footer,50px)))] max-lg:portrait:flex-none"
            >
                <form
                    className={cn('border-b border-[#e5e8ef] bg-white p-3', keypadOpen && touch && 'hidden')}
                    onSubmit={(e) => {
                        e.preventDefault();
                        void plotWords(prompt);
                    }}
                >
                    <label htmlFor="describe-graph" className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-[#0a0a0a]">
                        <Sparkles className="size-4 text-[#c2405f]" aria-hidden="true" />
                        Describe a graph in words
                    </label>
                    <div className="flex h-11 items-center rounded-lg border border-[#c3cad8] bg-white pr-1 focus-within:border-[#3b588c] focus-within:ring-2 focus-within:ring-[#3b588c]/30">
                        <input
                            id="describe-graph"
                            type="text"
                            value={prompt}
                            maxLength={300}
                            enterKeyHint="go"
                            autoComplete="off"
                            onChange={(e) => setPrompt(e.target.value)}
                            onFocus={() => setActiveId(null)}
                            placeholder="parabola with vertex (2, 3)"
                            className="h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-[#6b7485] lg:text-sm"
                        />
                        <button
                            type="submit"
                            disabled={busy || !prompt.trim()}
                            aria-label="Plot this description"
                            className="grid size-9 cursor-pointer place-items-center rounded-md bg-[#0a0a0a] text-white hover:bg-[#3b588c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] focus-visible:ring-offset-2 disabled:cursor-default disabled:bg-[#e5e8ef] disabled:text-[#6b7280]"
                        >
                            {busy ? (
                                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                            ) : (
                                <ArrowRight className="size-4" aria-hidden="true" />
                            )}
                        </button>
                    </div>
                    <p role="status" className={cn('text-[13px] leading-snug', message && 'mt-2', message?.ok ? 'text-[#374151]' : 'text-[#b42318]')}>
                        {busy ? 'Working it out…' : message?.text}
                    </p>
                </form>

                <ol aria-label="Expression list">
                    {equations.map((eq, index) => (
                        <ExpressionRow
                            key={eq.id}
                            equation={eq}
                            index={index}
                            active={eq.id === activeId}
                            useKeypad={keypadOpen && touch}
                            inputRef={(el) => {
                                if (el) inputs.current.set(eq.id, el);
                                else inputs.current.delete(eq.id);
                            }}
                            onFocus={() => {
                                setActiveId(eq.id);
                                if (touch) setKeypadOpen(true);
                            }}
                            onChange={(value) => updateEquation(eq.id, value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    if (equations[index + 1]) inputs.current.get(equations[index + 1].id)?.focus();
                                    else addRow();
                                } else if (e.key === 'Backspace' && !eq.expression && equations.length > 1) {
                                    e.preventDefault();
                                    removeRow(index);
                                } else if (e.key === 'ArrowUp' && index > 0) {
                                    e.preventDefault();
                                    inputs.current.get(equations[index - 1].id)?.focus();
                                } else if (e.key === 'ArrowDown' && equations[index + 1]) {
                                    e.preventDefault();
                                    inputs.current.get(equations[index + 1].id)?.focus();
                                }
                            }}
                            onColor={(color) => updateEquationColor(eq.id, color)}
                            onToggle={() => toggleVisibility(eq.id)}
                            onRemove={() => removeRow(index)}
                            onFromWords={() => void plotWords(eq.expression, eq.id)}
                        />
                    ))}
                </ol>

                {letters.length > 0 && (
                    <ul aria-label="Sliders">
                        {letters.map((letter) => (
                            <ParameterSlider
                                key={letter}
                                letter={letter}
                                value={params[letter] ?? 1}
                                onChange={(v) => setParam(letter, v)}
                            />
                        ))}
                    </ul>
                )}

                <button type="button" onClick={addRow} className={cn(button, 'm-1.5 h-11')}>
                    <Plus className="size-[18px]" aria-hidden="true" />
                    Add an expression
                </button>

                {equations.every((e) => !e.expression.trim()) && !(keypadOpen && touch) && (
                    <div className="px-4 pt-3 pb-5">
                        <h2 className="mb-2 text-[13px] text-[#4b5563]">Not sure where to start? Try one:</h2>
                        <ul className="flex flex-wrap gap-2">
                            {EXAMPLES.map((example) => (
                                <li key={example}>
                                    <button
                                        type="button"
                                        onClick={() => void plotWords(example)}
                                        className={exampleButton}
                                    >
                                        {example}
                                    </button>
                                </li>
                            ))}
                            <li>
                                <button type="button" onClick={showSliders} className={exampleButton}>
                                    Sine wave with sliders
                                </button>
                            </li>
                        </ul>
                    </div>
                )}

                {letters.length === 0 && !(keypadOpen && touch) && (
                    <p className="px-4 pt-1 pb-3 text-[13px] leading-5 text-[#4b5563]">
                        Use a letter for a number, like <code className="font-mono text-[#0a0a0a]">a</code> in{' '}
                        <code className="font-mono whitespace-nowrap text-[#0a0a0a]">y = a*x</code>, to get a slider you
                        can drag.
                    </p>
                )}
            </div>

            <div ref={footerRef} className="shrink-0">
                {keypadOpen ? (
                    <Keypad onInsert={insert} onAction={act} onClose={() => setKeypadOpen(false)} />
                ) : (
                    <div className="flex shrink-0 items-center justify-between border-t border-[#e5e8ef] bg-white px-1.5 py-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
                        <button type="button" onClick={toggleKeypad} className={button}>
                            <Calculator className="size-[18px]" aria-hidden="true" />
                            Keypad
                        </button>
                        {equations.length > 1 && (
                            <button type="button" onClick={clearEquations} className={button}>
                                <Trash2 className="size-[18px]" aria-hidden="true" />
                                Clear all
                            </button>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}

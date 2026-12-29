'use client';

import { useSyncExternalStore, type KeyboardEvent, type Ref } from 'react';
import { Eye, EyeOff, Sparkles, X } from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
} from '@/components/panelo-ui/ui/dropdown-menu';
import type { Equation } from '@/hooks/use-graph';
import { explainInvalid } from '@/lib/expression';
import { colorName, CURVE_COLORS } from '@/lib/graph-colors';
import { graphEngine } from '@/lib/graph-engine';
import { cn } from '@/lib/utils';

const iconButton =
    'grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-[#4b5563] hover:bg-[#eef1f6] hover:text-[#0a0a0a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]';

/** Three or more words and no operators: a sentence typed into the maths box. */
const looksLikeWords = (s: string) =>
    (s.match(/[a-z]{3,}/gi)?.length ?? 0) >= 2 && !/[=^*/]/.test(s);

export function ExpressionRow({
    equation,
    index,
    active,
    useKeypad,
    inputRef,
    onFocus,
    onChange,
    onKeyDown,
    onColor,
    onToggle,
    onRemove,
    onFromWords,
}: {
    equation: Equation;
    index: number;
    active: boolean;
    /** True while the on-screen keypad replaces the device keyboard. */
    useKeypad: boolean;
    inputRef: Ref<HTMLInputElement>;
    onFocus: () => void;
    onChange: (value: string) => void;
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
    onColor: (color: string) => void;
    onToggle: () => void;
    onRemove: () => void;
    onFromWords: () => void;
}) {
    const kind = useSyncExternalStore(
        graphEngine.subscribe,
        () => graphEngine.kind(equation.expression),
        () => 'pending' as const
    );
    const words = kind === 'invalid' && looksLikeWords(equation.expression);
    const errorId = `expression-error-${equation.id}`;
    const n = index + 1;

    return (
        <li
            className={cn(
                'border-b border-[#e5e8ef] bg-white',
                active && 'bg-[#f5f8fe] shadow-[inset_3px_0_0_#3b588c]'
            )}
        >
            <div className="flex items-center pr-1 pl-1.5">
                <DropdownMenu>
                    <DropdownMenuTrigger
                        className={iconButton}
                        aria-label={`Color of expression ${n}: ${colorName(equation.color)}`}
                    >
                        <span
                            className={cn('size-5 rounded-full border-[3px]', !equation.visible && 'bg-white!')}
                            style={{ backgroundColor: equation.color, borderColor: equation.color }}
                        />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-40">
                        <DropdownMenuRadioGroup value={equation.color} onValueChange={onColor}>
                            {CURVE_COLORS.map((c) => (
                                <DropdownMenuRadioItem key={c.value} value={c.value} className="min-h-10">
                                    <span className="mr-2 size-4 rounded-full" style={{ backgroundColor: c.value }} />
                                    {c.name}
                                </DropdownMenuRadioItem>
                            ))}
                        </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                </DropdownMenu>

                <input
                    ref={inputRef}
                    type="text"
                    value={equation.expression}
                    aria-label={`Expression ${n}`}
                    aria-invalid={kind === 'invalid' || undefined}
                    aria-describedby={kind === 'invalid' ? errorId : undefined}
                    placeholder={index === 0 ? 'y = sin(x)' : ''}
                    inputMode={useKeypad ? 'none' : 'text'}
                    enterKeyHint="next"
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={2000}
                    onFocus={onFocus}
                    onChange={(e) => onChange(e.target.value)}
                    onKeyDown={onKeyDown}
                    className={cn(
                        // 16px stops iOS from zooming the page when the field gets focus
                        'h-13 min-w-0 flex-1 bg-transparent px-1 font-mono text-base outline-none placeholder:text-[#6b7485] lg:text-[15px]',
                        equation.visible ? 'text-[#0a0a0a]' : 'text-[#6b7280]'
                    )}
                />

                <button
                    type="button"
                    aria-label={`${equation.visible ? 'Hide' : 'Show'} expression ${n}`}
                    onClick={onToggle}
                    className={iconButton}
                >
                    {equation.visible ? (
                        <Eye className="size-[18px]" aria-hidden="true" />
                    ) : (
                        <EyeOff className="size-[18px]" aria-hidden="true" />
                    )}
                </button>
                <button
                    type="button"
                    aria-label={`Delete expression ${n}`}
                    onClick={onRemove}
                    className={iconButton}
                >
                    <X className="size-[18px]" aria-hidden="true" />
                </button>
            </div>
            {kind === 'invalid' && (
                <div className="flex flex-wrap items-center gap-x-3 pr-3 pb-2 pl-[50px] text-[13px]">
                    <p id={errorId} className="text-[#b42318]">
                        {words ? 'This reads like a sentence, not an equation.' : explainInvalid(equation.expression)}
                    </p>
                    {words && (
                        <button
                            type="button"
                            onClick={onFromWords}
                            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md font-medium text-[#2f5fb3] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]"
                        >
                            <Sparkles className="size-4" aria-hidden="true" />
                            Turn it into one
                        </button>
                    )}
                </div>
            )}
        </li>
    );
}


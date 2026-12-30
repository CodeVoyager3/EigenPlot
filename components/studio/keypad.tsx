'use client';

import { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Delete } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface KeypadToken {
    label: string;
    insert: string;
    /** Spoken name, when the label is a symbol. */
    name?: string;
    variant?: 'operator' | 'variable';
}

/** Keeps the visible letters in the name, so saying "tap sin" works with voice control. */
const spokenName = ({ label, name }: KeypadToken) =>
    name && name !== label && /[a-z]/i.test(label) ? `${label}, ${name}` : (name ?? label);

/** Inserts `fn()` with the cursor between the brackets. */
const fn = (label: string, call: string, name: string): KeypadToken => ({
    label, insert: `${call}()`, name,
});
const digit = (label: string): KeypadToken => ({ label, insert: label });
const op = (label: string, insert: string, name: string): KeypadToken => ({
    label, insert, name, variant: 'operator',
});
const variable = (label: string, insert: string, name = label): KeypadToken => ({
    label, insert, name, variant: 'variable',
});

const TABS: { id: string; label: string; keys: KeypadToken[] }[] = [
    {
        id: 'main',
        label: '123',
        keys: [
            variable('x', 'x'), variable('y', 'y'), op('x²', '^2', 'Squared'), op('xⁿ', '^', 'To the power of'), fn('√', 'sqrt', 'Square root'), op('=', '=', 'Equals'),
            digit('7'), digit('8'), digit('9'), op('÷', '/', 'Divide'), op('(', '(', 'Open bracket'), op(')', ')', 'Close bracket'),
            digit('4'), digit('5'), digit('6'), op('×', '*', 'Multiply'), fn('sin', 'sin', 'Sine'), fn('cos', 'cos', 'Cosine'),
            digit('1'), digit('2'), digit('3'), op('−', '-', 'Minus'), fn('ln', 'ln', 'Natural log'), fn('|x|', 'abs', 'Absolute value'),
            digit('0'), digit('.'), variable('π', 'pi', 'Pi'), op('+', '+', 'Plus'), variable('e', 'e'), variable('θ', 'theta', 'Theta'),
        ],
    },
    {
        id: 'functions',
        label: 'Functions',
        keys: [
            fn('sin', 'sin', 'Sine'), fn('cos', 'cos', 'Cosine'), fn('tan', 'tan', 'Tangent'), fn('sin⁻¹', 'asin', 'Inverse sine'), fn('cos⁻¹', 'acos', 'Inverse cosine'), fn('tan⁻¹', 'atan', 'Inverse tangent'),
            fn('sec', 'sec', 'Secant'), fn('csc', 'csc', 'Cosecant'), fn('cot', 'cot', 'Cotangent'), fn('sinh', 'sinh', 'Hyperbolic sine'), fn('cosh', 'cosh', 'Hyperbolic cosine'), fn('tanh', 'tanh', 'Hyperbolic tangent'),
            fn('ln', 'ln', 'Natural log'), fn('log₁₀', 'log10', 'Log base 10'), fn('log₂', 'log2', 'Log base 2'), fn('eˣ', 'exp', 'Exponential'), fn('√', 'sqrt', 'Square root'), fn('∛', 'cbrt', 'Cube root'),
            fn('|x|', 'abs', 'Absolute value'), fn('⌊x⌋', 'floor', 'Round down'), fn('⌈x⌉', 'ceil', 'Round up'), fn('sgn', 'sign', 'Sign'), variable('a', 'a', 'Slider a'), variable('b', 'b', 'Slider b'),
        ],
    },
    {
        id: 'types',
        label: 'Graph types',
        keys: [
            op('y =', 'y = ', 'Function of x'), op('r =', 'r = ', 'Polar curve'), op('dy/dx =', 'dy/dx = ', 'Slope field'),
            { label: 'vec( , )', insert: 'vec(y, -x)', name: 'Vector field', variant: 'operator' },
            { label: 'x² + y² =', insert: 'x^2 + y^2 = ', name: 'Circle', variant: 'operator' },
            variable('θ', 'theta', 'Theta'),
        ],
    },
];

export type KeypadAction = 'backspace' | 'left' | 'right';

const control =
    'grid h-10 min-w-10 cursor-pointer place-items-center @max-[374px]:min-w-9 @max-[345px]:min-w-8 [@media(max-height:460px)]:h-8 rounded-lg text-[#374151] hover:bg-[#e8ecf3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]';

export function Keypad({
    onInsert,
    onAction,
    onClose,
}: {
    onInsert: (token: KeypadToken) => void;
    onAction: (action: KeypadAction) => void;
    onClose: () => void;
}) {
    const [active, setActive] = useState(TABS[0].id);
    const tab = TABS.find((t) => t.id === active) ?? TABS[0];

    return (
        <div
            role="group"
            aria-label="Math keypad"
            // On sideways phones the keys shrink, then scroll, so one expression always fits above them
            className="@container shrink-0 border-t border-[#d5dbe6] bg-[#f3f5f9] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] [@media(max-height:460px)]:max-h-[calc(100dvh-104px)] [@media(max-height:460px)]:overflow-y-auto [@media(max-height:460px)]:pt-0.5 [@media(max-height:460px)]:pb-[max(0.25rem,env(safe-area-inset-bottom))]"
            // Keep the cursor in the expression while keys are pressed
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
        >
            <div className="mb-1 flex items-center justify-between">
                <div className="flex" role="group" aria-label="Key sets">
                    {TABS.map((t) => (
                        <button
                            key={t.id}
                            type="button"
                            aria-pressed={t.id === active}
                            onClick={() => setActive(t.id)}
                            className={cn(
                                'h-10 cursor-pointer rounded-lg px-2.5 text-[13px] font-medium whitespace-nowrap @max-[400px]:px-1.5 @max-[374px]:px-1 @max-[345px]:px-0.5 [@media(max-height:460px)]:h-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]',
                                t.id === active ? 'text-[#0a0a0a] underline decoration-[#3b588c] decoration-2 underline-offset-[6px]' : 'text-[#4b5563]'
                            )}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                <div className="flex">
                    <button type="button" aria-label="Move cursor left" className={cn(control, '@max-[305px]:hidden')} onClick={() => onAction('left')}>
                        <ChevronLeft className="size-5" aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Move cursor right" className={cn(control, '@max-[305px]:hidden')} onClick={() => onAction('right')}>
                        <ChevronRight className="size-5" aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Backspace" className={control} onClick={() => onAction('backspace')}>
                        <Delete className="size-5" aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Close keypad" className={control} onClick={onClose}>
                        <ChevronDown className="size-5" aria-hidden="true" />
                    </button>
                </div>
            </div>
            <div className={cn('grid gap-1.5 [@media(max-height:460px)]:gap-1', tab.id === 'types' ? 'grid-cols-3' : 'grid-cols-6')}>
                {tab.keys.map((key) => (
                    <button
                        key={key.label}
                        type="button"
                        aria-label={spokenName(key)}
                        onClick={() => onInsert(key)}
                        className={cn(
                            'h-11 cursor-pointer touch-manipulation rounded-lg text-[15px] font-medium text-[#0a0a0a] shadow-[0_1px_0_#c9d0dc] active:translate-y-px active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] [@media(max-height:620px)]:h-9 [@media(max-height:460px)]:h-8',
                            key.variant === 'operator' && 'bg-[#e4e9f2] hover:bg-[#d9e0ec]',
                            key.variant === 'variable' && 'bg-[#dbe7fa] text-[#27437a] hover:bg-[#cbdcf7]',
                            !key.variant && 'bg-white hover:bg-[#fafbfd]'
                        )}
                    >
                        {key.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

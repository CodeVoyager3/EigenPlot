'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ChevronDown, Delete, Keyboard } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface KeypadToken {
  label: string;
  insert: string;
  /** Cursor offset from end of inserted string (e.g. -1 to place cursor inside `()`) */
  cursorOffset?: number;
  variant?: 'default' | 'operator' | 'accent' | 'muted';
  ariaLabel?: string;
}

type KeypadTab = 'main' | 'trig' | 'func';

const MAIN_KEYS: KeypadToken[] = [
  { label: 'x', insert: 'x', variant: 'accent' },
  { label: 'y', insert: 'y', variant: 'accent' },
  { label: 'x²', insert: '^2', variant: 'muted', ariaLabel: 'Squared' },
  { label: 'xʸ', insert: '^', variant: 'muted', ariaLabel: 'Power' },
  { label: '√', insert: 'sqrt()', cursorOffset: -1, variant: 'muted', ariaLabel: 'Square root' },
  { label: '(', insert: '(', variant: 'muted' },
  { label: ')', insert: ')', variant: 'muted' },
  { label: 'π', insert: 'pi', variant: 'muted', ariaLabel: 'Pi' },
  { label: 'e', insert: 'e', variant: 'muted', ariaLabel: 'Euler number e' },
  { label: '=', insert: '=', variant: 'operator', ariaLabel: 'Equals' },

  { label: '7', insert: '7' },
  { label: '8', insert: '8' },
  { label: '9', insert: '9' },
  { label: '÷', insert: '/', variant: 'operator', ariaLabel: 'Divide' },
  { label: '|x|', insert: 'abs()', cursorOffset: -1, variant: 'muted', ariaLabel: 'Absolute value' },

  { label: '4', insert: '4' },
  { label: '5', insert: '5' },
  { label: '6', insert: '6' },
  { label: '×', insert: '*', variant: 'operator', ariaLabel: 'Multiply' },
  { label: 'ln', insert: 'ln()', cursorOffset: -1, variant: 'muted', ariaLabel: 'Natural logarithm' },

  { label: '1', insert: '1' },
  { label: '2', insert: '2' },
  { label: '3', insert: '3' },
  { label: '−', insert: '-', variant: 'operator', ariaLabel: 'Subtract' },
  { label: 'sin', insert: 'sin()', cursorOffset: -1, variant: 'muted', ariaLabel: 'Sine' },

  { label: '0', insert: '0' },
  { label: '.', insert: '.' },
  { label: 'θ', insert: 'theta', variant: 'accent', ariaLabel: 'Theta' },
  { label: '+', insert: '+', variant: 'operator', ariaLabel: 'Add' },
  { label: 'cos', insert: 'cos()', cursorOffset: -1, variant: 'muted', ariaLabel: 'Cosine' },
];

const TRIG_KEYS: KeypadToken[] = [
  { label: 'sin', insert: 'sin()', cursorOffset: -1, ariaLabel: 'Sine' },
  { label: 'cos', insert: 'cos()', cursorOffset: -1, ariaLabel: 'Cosine' },
  { label: 'tan', insert: 'tan()', cursorOffset: -1, ariaLabel: 'Tangent' },
  { label: 'sin⁻¹', insert: 'asin()', cursorOffset: -1, ariaLabel: 'Arcsine' },
  { label: 'cos⁻¹', insert: 'acos()', cursorOffset: -1, ariaLabel: 'Arccosine' },
  { label: 'tan⁻¹', insert: 'atan()', cursorOffset: -1, ariaLabel: 'Arctangent' },
  { label: 'sinh', insert: 'sinh()', cursorOffset: -1, ariaLabel: 'Hyperbolic sine' },
  { label: 'cosh', insert: 'cosh()', cursorOffset: -1, ariaLabel: 'Hyperbolic cosine' },
  { label: 'tanh', insert: 'tanh()', cursorOffset: -1, ariaLabel: 'Hyperbolic tangent' },
  { label: 'π', insert: 'pi', variant: 'accent', ariaLabel: 'Pi' },
  { label: 'τ', insert: 'tau', variant: 'accent', ariaLabel: 'Tau (2 pi)' },
  { label: 'θ', insert: 'theta', variant: 'accent', ariaLabel: 'Theta' },
];

const FUNC_KEYS: KeypadToken[] = [
  { label: 'ln', insert: 'ln()', cursorOffset: -1, ariaLabel: 'Natural log' },
  { label: 'log₁₀', insert: 'log10()', cursorOffset: -1, ariaLabel: 'Base 10 log' },
  { label: 'eˣ', insert: 'exp()', cursorOffset: -1, ariaLabel: 'Exponential' },
  { label: '10ˣ', insert: '10^()', cursorOffset: -1, ariaLabel: '10 to the power' },
  { label: '√x', insert: 'sqrt()', cursorOffset: -1, ariaLabel: 'Square root' },
  { label: '∛x', insert: 'cbrt()', cursorOffset: -1, ariaLabel: 'Cube root' },
  { label: '|x|', insert: 'abs()', cursorOffset: -1, ariaLabel: 'Absolute value' },
  { label: '⌊x⌋', insert: 'floor()', cursorOffset: -1, ariaLabel: 'Floor' },
  { label: '⌈x⌉', insert: 'ceil()', cursorOffset: -1, ariaLabel: 'Ceiling' },
  { label: 'sgn', insert: 'sign()', cursorOffset: -1, ariaLabel: 'Sign' },
  { label: 'e', insert: 'e', variant: 'accent', ariaLabel: 'Euler number' },
  { label: 'a', insert: 'a', variant: 'accent', ariaLabel: 'Parameter a' },
];

interface ScientificKeypadProps {
  isOpen: boolean;
  activeIndex: number | null;
  onInsert: (token: KeypadToken) => void;
  onBackspace: () => void;
  onClear: () => void;
  onClose: () => void;
}

export function ScientificKeypad({
  isOpen,
  activeIndex,
  onInsert,
  onBackspace,
  onClear,
  onClose,
}: ScientificKeypadProps) {
  const [tab, setTab] = useState<KeypadTab>('main');
  const reduceMotion = useReducedMotion() ?? false;

  const keys = tab === 'main' ? MAIN_KEYS : tab === 'trig' ? TRIG_KEYS : FUNC_KEYS;

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
          onMouseDown={(e) => e.preventDefault()}
          className="mt-auto rounded-2xl border border-border/80 bg-card/95 p-3 shadow-lg backdrop-blur-md"
          role="region"
          aria-label="Scientific calculator keypad"
        >
          {/* Top bar: Category tabs + Backspace/Clear/Close */}
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Function categories"
              className="inline-flex items-center rounded-lg border border-border/70 bg-muted/60 p-0.5"
            >
              {(
                [
                  { id: 'main', label: '123' },
                  { id: 'trig', label: 'Trig' },
                  { id: 'func', label: 'Log & Misc' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    'cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    tab === item.id
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {activeIndex !== null && (
                <span className="mr-1 hidden font-mono text-[11px] text-muted-foreground sm:inline">
                  #{activeIndex + 1}
                </span>
              )}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onBackspace}
                aria-label="Backspace"
                title="Backspace"
                className="inline-flex h-7 cursor-pointer items-center justify-center rounded-md border border-border/70 bg-muted/50 px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Delete className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onClear}
                aria-label="Clear expression"
                title="Clear expression"
                className="inline-flex h-7 cursor-pointer items-center justify-center rounded-md border border-border/70 bg-muted/50 px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                AC
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onClose}
                aria-label="Hide scientific keypad"
                title="Hide keypad"
                className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ChevronDown className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Keys Grid */}
          <div
            className={cn(
              'grid gap-1.5',
              tab === 'main' ? 'grid-cols-5' : 'grid-cols-4'
            )}
          >
            {keys.map((key) => (
              <button
                key={`${tab}-${key.label}`}
                type="button"
                aria-label={key.ariaLabel ?? key.label}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsert(key)}
                className={cn(
                  'flex h-11 cursor-pointer items-center justify-center rounded-lg border text-sm font-medium transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c] lg:h-9 lg:text-xs',
                  key.variant === 'accent' &&
                    'border-[#b9cbe8] bg-[#eef4fc] font-mono text-[#3b588c] hover:bg-[#dce8fa]',
                  key.variant === 'operator' &&
                    'border-[#e5e8ef] bg-[#f7f9fc] font-mono text-sm text-[#0a0a0a] hover:bg-[#eef1f6]',
                  key.variant === 'muted' &&
                    'border-[#e5e8ef] bg-[#fafbfd] font-mono text-[#0a0a0a] hover:bg-[#f1f5f9]',
                  !key.variant &&
                    'border-[#e5e8ef] bg-white font-mono text-sm text-[#0a0a0a] hover:bg-[#f7f9fc]'
                )}
              >
                {key.label}
              </button>
            ))}
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Keyboard className="size-3" aria-hidden="true" />
              <span>Click any key to insert at cursor</span>
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

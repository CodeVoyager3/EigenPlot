'use client';

import { useState } from 'react';

const DEFAULT_LIMIT = 10;

const show = (n: number) => String(Number(n.toFixed(4)));

export function ParameterSlider({
    letter,
    value,
    onChange,
}: {
    letter: string;
    value: number;
    onChange: (value: number) => void;
}) {
    // While typing, the text may be half a number ("-", "2."), so it is kept separately
    const [draft, setDraft] = useState<string | null>(null);
    // The range widens for typed values, but never moves while the thumb is dragged
    const [limit, setLimit] = useState(() => Math.max(DEFAULT_LIMIT, Math.ceil(Math.abs(value))));

    return (
        <li className="flex items-center gap-3 border-b border-[#e5e8ef] bg-white py-1.5 pr-3 pl-4">
            <label className="flex shrink-0 items-center gap-1.5 font-mono text-[15px]">
                {letter} =
                <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Value of ${letter}`}
                    value={draft ?? show(value)}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                        setDraft(e.target.value);
                        const n = Number(e.target.value.replace('−', '-'));
                        if (e.target.value.trim() && Number.isFinite(n)) {
                            setLimit((l) => Math.max(l, Math.ceil(Math.abs(n))));
                            onChange(n);
                        }
                    }}
                    onBlur={() => setDraft(null)}
                    className="h-9 w-17 rounded-md border border-[#c3cad8] bg-white px-2 text-base outline-none focus:border-[#3b588c] focus:ring-2 focus:ring-[#3b588c]/30 lg:text-[15px]"
                />
            </label>
            <input
                type="range"
                aria-label={`Slider for ${letter}`}
                min={-limit}
                max={limit}
                step={limit / 100}
                value={value}
                onChange={(e) => onChange(Number(e.target.value))}
                className="h-10 min-w-0 flex-1 cursor-pointer touch-pan-y accent-[#3b588c]"
            />
        </li>
    );
}

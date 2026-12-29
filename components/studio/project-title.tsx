'use client';

import { useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { renameProject } from '@/app/dashboard/actions';

/** The project name, editable in place. */
export function ProjectTitle({ projectId, initialName }: { projectId: string; initialName: string }) {
    const [name, setName] = useState(initialName);
    const [draft, setDraft] = useState<string | null>(null);
    const [failed, setFailed] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);

    const finish = async (save: boolean) => {
        const next = draft?.trim();
        setDraft(null);
        requestAnimationFrame(() => buttonRef.current?.focus());
        if (!save || !next || next === name) return;
        const previous = name;
        setName(next);
        const ok = await renameProject(projectId, next).then((r) => !r.error, () => false);
        setFailed(!ok);
        if (!ok) setName(previous);
    };

    if (draft !== null) {
        return (
            <input
                autoFocus
                aria-label="Graph name"
                value={draft}
                maxLength={120}
                onChange={(e) => setDraft(e.target.value)}
                onFocus={(e) => e.target.select()}
                onBlur={() => void finish(true)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') e.currentTarget.blur();
                    if (e.key === 'Escape') {
                        e.stopPropagation();
                        void finish(false);
                    }
                }}
                className="h-10 w-full max-w-72 min-w-0 rounded-lg border border-[#3b588c] px-2 text-base font-semibold outline-none ring-2 ring-[#3b588c]/30 lg:text-[15px]"
            />
        );
    }
    return (
        <h1 className="min-w-0">
            <button
                ref={buttonRef}
                type="button"
                title="Rename"
                onClick={() => setDraft(name)}
                className="group flex h-10 max-w-full cursor-pointer items-center gap-2 rounded-lg px-2 text-[15px] font-semibold hover:bg-[#f1f4f9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]"
            >
                <span className="truncate">{name}</span>
                <span className="sr-only">, rename</span>
                <Pencil className="size-3.5 shrink-0 text-[#5b6577] max-sm:hidden" aria-hidden="true" />
            </button>
            {failed && <span role="alert" className="sr-only">The new name could not be saved</span>}
        </h1>
    );
}

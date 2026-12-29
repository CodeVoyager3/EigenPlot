'use client';

import Link from 'next/link';
import { Check, CloudOff, Loader2, TriangleAlert } from 'lucide-react';
import { useGraph } from '@/hooks/use-graph';

const link =
    'rounded font-medium text-[#0a0a0a] underline underline-offset-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3b588c]';

/** Always answers "is my work safe?", and offers the fix when it is not. */
export function SaveIndicator() {
    const { saveStatus, retrySave } = useGraph();
    return (
        <p role="status" className="flex items-center gap-1.5 text-[13px] whitespace-nowrap text-[#4b5563]">
            {saveStatus === 'saved' && (
                <>
                    <Check className="size-4 text-[#0b7a6f]" aria-hidden="true" /> Saved
                </>
            )}
            {saveStatus === 'saving' && (
                <>
                    <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Saving…
                </>
            )}
            {saveStatus === 'offline' && (
                <>
                    <CloudOff className="size-4 text-[#a8560b]" aria-hidden="true" />
                    <span>
                        Offline<span className="max-sm:hidden">, will save when you reconnect</span>
                    </span>
                </>
            )}
            {saveStatus === 'signed-out' && (
                <>
                    <TriangleAlert className="size-4 text-[#b42318]" aria-hidden="true" />
                    <Link href="/login" className={link}>Sign in to save</Link>
                </>
            )}
            {saveStatus === 'error' && (
                <>
                    <TriangleAlert className="size-4 text-[#b42318]" aria-hidden="true" /> Not saved
                    <button type="button" onClick={retrySave} className={link}>Try again</button>
                </>
            )}
        </p>
    );
}

'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { Save } from 'lucide-react';
import { createProjectFromGraph } from '@/app/dashboard/actions';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGraph } from '@/hooks/use-graph';
import { useHydrated } from '@/hooks/use-hydrated';

/** Turns the calculator's graph into a saved project, signing the visitor up on the way if needed. */
export function SaveAsProject({ className }: { className: string }) {
    const auth = useAuth();
    const isSignedIn = useHydrated() && auth.isSignedIn;
    const router = useRouter();
    const { equations, params, viewportRef } = useGraph();
    const [open, setOpen] = useState(false);
    const [name, setName] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();

    // Back from sign-up with ?save=1: the graph was restored from this browser, carry on
    useEffect(() => {
        if (!isSignedIn || !new URLSearchParams(window.location.search).has('save')) return;
        window.history.replaceState(null, '', '/calculator');
        const timer = setTimeout(() => setOpen(true));
        return () => clearTimeout(timer);
    }, [isSignedIn]);

    const label = (
        <>
            <Save className="size-[18px]" aria-hidden="true" />
            <span>Save</span>
        </>
    );
    if (!isSignedIn) {
        return (
            <Link
                href={`/signup?redirect_url=${encodeURIComponent('/calculator?save=1')}`}
                aria-label="Save this graph (free account)"
                className={className}
            >
                {label}
            </Link>
        );
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <button type="button" onClick={() => setOpen(true)} className={className}>
                {label}
            </button>
            <DialogContent className="sm:max-w-md">
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        setError(null);
                        startTransition(async () => {
                            const result = await createProjectFromGraph({
                                name,
                                equations,
                                params,
                                viewport: viewportRef.current,
                            }).catch(() => ({ error: 'Could not reach the server. Your graph is still here.' }));
                            if ('id' in result) router.push(`/dashboard/${result.id}`);
                            else setError(result.error);
                        });
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Save this graph</DialogTitle>
                        <DialogDescription>
                            It will appear in My graphs, and later changes save by themselves.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-5">
                        <Label htmlFor="save-graph-name">Name</Label>
                        <Input
                            id="save-graph-name"
                            value={name}
                            maxLength={120}
                            placeholder="Untitled graph"
                            autoFocus
                            className="h-11 text-base"
                            onChange={(e) => setName(e.target.value)}
                        />
                        {error && <p role="alert" className="text-sm text-[#b42318]">{error}</p>}
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" className="h-11" onClick={() => setOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" className="h-11" disabled={pending}>
                            {pending ? 'Saving…' : 'Save graph'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

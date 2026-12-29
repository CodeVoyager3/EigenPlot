import { useSyncExternalStore } from 'react';

const never = () => () => {};

/**
 * False on the server and during hydration, true afterwards. Anything that depends
 * on Clerk's browser script needs it: when that script is cached it can finish before
 * React hydrates, and the page would no longer match the server's HTML.
 */
export function useHydrated(): boolean {
    return useSyncExternalStore(never, () => true, () => false);
}

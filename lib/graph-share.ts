import type { Equation, Viewport } from '@/hooks/use-graph';
import { colorForIndex } from '@/lib/graph-colors';
import { parseParams, parseViewport } from '@/lib/project-state';

interface CompactGraphPayload {
    v: 1;
    eq: { e: string; c: string; v: 0 | 1 }[];
    vp: [number, number, number, number];
    /** Slider values, when the graph uses any. */
    p?: Record<string, number>;
}

function toBase64Url(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function compressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
    if (typeof CompressionStream === 'undefined') return null;
    try {
        const cs = new CompressionStream('deflate-raw');
        const writer = cs.writable.getWriter();
        const copy = new Uint8Array(input.byteLength);
        copy.set(input);
        await writer.write(copy);
        await writer.close();
        const buf = await new Response(cs.readable).arrayBuffer();
        return new Uint8Array(buf);
    } catch {
        return null;
    }
}

async function decompressDeflateRaw(input: Uint8Array): Promise<Uint8Array | null> {
    if (typeof DecompressionStream === 'undefined') return null;
    try {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        const copy = new Uint8Array(input.byteLength);
        copy.set(input);
        await writer.write(copy);
        await writer.close();
        const buf = await new Response(ds.readable).arrayBuffer();
        return new Uint8Array(buf);
    } catch {
        return null;
    }
}

/**
 * Encodes equations and viewport into a compact URL-safe token (`z.` prefix = deflate-raw, `r.` = raw UTF-8).
 */
export async function encodeGraphState(
    equations: Equation[],
    viewport: Viewport,
    params: Record<string, number> = {}
): Promise<string> {
    const payload: CompactGraphPayload = {
        v: 1,
        eq: equations
            .filter((item) => item.expression.trim().length > 0)
            .map((item) => ({
                e: item.expression,
                c: item.color,
                v: item.visible ? 1 : 0,
            })),
        vp: [
            Number(viewport.xMin.toPrecision(14)),
            Number(viewport.xMax.toPrecision(14)),
            Number(viewport.yMin.toPrecision(14)),
            Number(viewport.yMax.toPrecision(14)),
        ],
        ...(Object.keys(params).length > 0 ? { p: params } : {}),
    };

    const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
    const compressed = await compressDeflateRaw(jsonBytes);

    if (compressed && compressed.length < jsonBytes.length) {
        return `z.${toBase64Url(compressed)}`;
    }
    return `r.${toBase64Url(jsonBytes)}`;
}

export async function decodeGraphState(
    token: string
): Promise<{ equations: Equation[]; viewport: Viewport; params: Record<string, number> } | null> {
    try {
        let jsonBytes: Uint8Array | null = null;
        if (token.startsWith('z.')) {
            jsonBytes = await decompressDeflateRaw(fromBase64Url(token.slice(2)));
        } else if (token.startsWith('r.')) {
            jsonBytes = fromBase64Url(token.slice(2));
        } else {
            return null;
        }

        if (!jsonBytes) return null;
        const parsed = JSON.parse(new TextDecoder().decode(jsonBytes)) as Partial<CompactGraphPayload>;
        if (parsed.v !== 1 || !Array.isArray(parsed.eq) || !Array.isArray(parsed.vp) || parsed.vp.length !== 4) {
            return null;
        }

        const [xMin, xMax, yMin, yMax] = parsed.vp;
        const viewport = parseViewport({ xMin, xMax, yMin, yMax });
        if (!viewport) return null;

        const now = Date.now();
        const equations: Equation[] = parsed.eq
            .filter((item) => item && typeof item.e === 'string')
            .slice(0, 100)
            .map((item, idx) => ({
                id: `shared-${now}-${idx}-${Math.random().toString(36).slice(2, 10)}`,
                expression: item.e.slice(0, 2000),
                // Colours come from the URL, so only plain hex is accepted
                color: /^#[0-9a-f]{6}$/i.test(item.c) ? item.c : colorForIndex(idx),
                visible: item.v !== 0,
                createdAt: now + idx,
            }));

        return { equations, viewport, params: parseParams(parsed.p) };
    } catch {
        return null;
    }
}

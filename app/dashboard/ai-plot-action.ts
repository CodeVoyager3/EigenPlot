'use server';

import { askEigen, askGroq, isMathPrompt } from '@/lib/ai-models';
import { translateLocally, type Translation } from '@/lib/math-language';

export type AIPlotResult = Translation;

const MAX_PROMPT = 300;
const NOT_MATHS: AIPlotResult = {
    equations: [],
    summary: 'I can only draw math. Try something like “parabola with vertex (2, 3)”.',
};
const NOT_UNDERSTOOD: AIPlotResult = {
    equations: [],
    summary: 'I could not turn that into an equation. Try naming the curve and its numbers, or type the equation.',
};

/** How long Eigen gets on its own before Groq is asked as well. */
const HEAD_START_MS = 900;
const DEADLINE_MS = 6000;

/**
 * First usable answer wins. Eigen sleeps on a free tier and can take
 * many seconds to wake, so it is raced rather than waited for.
 */
function askModels(prompt: string): Promise<AIPlotResult | null> {
    const controller = new AbortController();
    const { signal } = controller;
    return new Promise((resolve) => {
        let pending = 2;
        let groqStarted = false;
        const finish = (result: AIPlotResult | null) => {
            clearTimeout(headStart);
            clearTimeout(deadline);
            resolve(result);
            controller.abort();
        };
        const settle = (answer: Promise<AIPlotResult | null>, then?: () => void) =>
            void answer
                .catch((err) => {
                    if (!signal.aborted) console.warn('[EigenPlot AI] Model call failed:', err);
                    return null;
                })
                .then((result) => {
                    pending--;
                    if (result || pending === 0) finish(result);
                    else then?.();
                });
        const startGroq = () => {
            if (groqStarted) return;
            groqStarted = true;
            settle(askGroq(prompt, signal));
        };
        const headStart = setTimeout(startGroq, process.env.EIGENPLOT_MODEL_URL ? HEAD_START_MS : 0);
        const deadline = setTimeout(() => finish(null), DEADLINE_MS);
        settle(askEigen(prompt, signal), startGroq);
    });
}

/** Repeated prompts are common ("sine wave"), and a warm server can answer them at once. */
const cache = new Map<string, AIPlotResult>();
const CACHE_LIMIT = 500;

export async function generateEquationsFromPrompt(prompt: string): Promise<AIPlotResult> {
    if (typeof prompt !== 'string') return NOT_UNDERSTOOD;
    const text = prompt.trim().slice(0, MAX_PROMPT);
    if (!text) return { equations: [], summary: '' };

    const local = translateLocally(text);
    if (local) return local;
    if (!isMathPrompt(text)) return NOT_MATHS;

    const key = text.toLowerCase().replace(/\s+/g, ' ');
    const cached = cache.get(key);
    if (cached) return cached;

    const answer = await askModels(text);
    if (answer) {
        if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
        cache.set(key, answer);
        return answer;
    }
    return translateLocally(text, true) ?? NOT_UNDERSTOOD;
}

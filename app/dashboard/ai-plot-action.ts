'use server';

import { isPlausibleExpression } from '@/lib/expression';
import { translateLocally, type Translation } from '@/lib/math-language';

export type AIPlotResult = Translation;

const SYSTEM_PROMPT = `You are the mathematical expression compiler for EigenPlot, a graphing engine.
Convert the user's natural-language request into 1 to 4 valid EigenPlot expressions.

Supported grammars:
1. Explicit functions of x: "y = exp(-0.15*x) * sin(2.5*x)"
2. Implicit relations in x and y: "(x^2 + y^2 - 4)^3 = x^2 * y^3" or "x^2/16 + y^2/9 = 1"
3. Polar curves in theta: "r = 4 * cos(5 * theta)"
4. Slope fields: "dy/dx = x - y"
5. Vector fields / phase portraits: "vec(-y, x - 0.3*y)"

Rules:
- Use every number the user gives. A circle of radius 3 is x^2 + y^2 = 9.
- A rose r = cos(k*theta) has k petals for odd k and 2k petals for even k.
- Shifted right by h means (x - h). Work out derivatives, integrals and tangent lines yourself.
- Allowed functions: sin, cos, tan, sec, csc, cot, asin, acos, atan, sinh, cosh, tanh, exp, ln, log10, log2, sqrt, cbrt, abs, floor, ceil, sign.
- Constants: pi, e, tau, phi. No inequalities, parametric curves or piecewise notation.
- If the request is not about mathematics, return an empty equations list.
- Return strictly valid JSON: {"equations": ["..."], "summary": "One short plain sentence"}.`;

const MAX_PROMPT = 300;
const NOT_MATHS: AIPlotResult = {
    equations: [],
    summary: 'I can only draw math. Try something like “parabola with vertex (2, 3)”.',
};
const NOT_UNDERSTOOD: AIPlotResult = {
    equations: [],
    summary: 'I could not turn that into an equation. Try naming the curve and its numbers, or type the equation.',
};

const MATH_INTENT_RE =
    /\b(sin|cos|tan|csc|sec|cot|asin|acos|atan|sinh|cosh|tanh|exp|exponential|ln|log|logarithm|logarithmic|sqrt|root|cbrt|abs|absolute|parabola|quadratic|cubic|quartic|polynomial|linear|line|slope|intercept|circle|ellipse|hyperbola|conic|cardioid|lemniscate|lissajous|rose|petal|spiral|heart|infinity|sine|cosine|tangent|wave|harmonic|oscillator|damped|decay|envelope|fourier|gaussian|bell|sigmoid|logistic|reciprocal|asymptote|polar|implicit|explicit|parametric|curve|function|equation|formula|derivative|integral|extremum|extrema|maximum|minimum|vertex|roots?|vector|field|direction|phase|portrait|pendulum|ode|differential|attractor|volterra|lotka|predator|prey|radius|amplitude|frequency|period|graph|plot)\b/gi;

function isMathPrompt(prompt: string): boolean {
    if (/[=^]|dy\/dx|vec\s*\(/i.test(prompt)) return true;
    const matches = prompt.match(MATH_INTENT_RE) ?? [];
    if (matches.length === 0) return false;
    const ambiguousOnly = matches.every((m) =>
        /^(plot|graph|line|wave|heart|root|bell|field|period|rose|function|direction|minimum|maximum)$/i.test(m)
    );
    return !ambiguousOnly || /\b(x|y|r|theta|equation|curve|math|radius|degree|petal)\b|\d/i.test(prompt);
}

/** Keeps only drawable equations; null when a model returned nothing usable. */
function clean(data: { equations?: unknown; summary?: unknown }): AIPlotResult | null {
    if (!Array.isArray(data.equations)) return null;
    const equations = data.equations
        .map((e) => String(e).trim())
        .filter(isPlausibleExpression)
        .slice(0, 4);
    if (equations.length === 0) return null;
    const summary = typeof data.summary === 'string' ? data.summary.trim().slice(0, 200) : '';
    return { equations, summary: summary || `Plotted ${equations.join(', ')}.` };
}

/** Eigen is EigenPlot's own fine-tuned model; see ml/README.md. */
async function askEigen(prompt: string, signal: AbortSignal): Promise<AIPlotResult | null> {
    const baseUrl = process.env.EIGENPLOT_MODEL_URL?.trim().replace(/\/+$/, '');
    if (!baseUrl) return null;
    const token = process.env.EIGENPLOT_MODEL_API_KEY?.trim();
    const res = await fetch(`${baseUrl}/translate`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ prompt }),
        signal,
    });
    return res.ok ? clean(await res.json()) : null;
}

async function askGroq(prompt: string, signal: AbortSignal): Promise<AIPlotResult | null> {
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) return null;
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
            temperature: 0,
            response_format: { type: 'json_object' },
            messages: [
                { role: 'system', content: SYSTEM_PROMPT },
                { role: 'user', content: prompt },
            ],
        }),
        signal,
    });
    if (!res.ok) {
        console.warn(`[EigenPlot AI] Groq returned ${res.status}`);
        return null;
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    return content ? clean(JSON.parse(content)) : null;
}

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

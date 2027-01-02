/** The two language models behind the sentence box. Server only; also used by scripts/compare-models.mjs. */
import { isPlausibleExpression } from '@/lib/expression';
import type { Translation } from '@/lib/math-language';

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

const MATH_INTENT_RE =
    /\b(sin|cos|tan|csc|sec|cot|asin|acos|atan|sinh|cosh|tanh|exp|exponential|ln|log|logarithm|logarithmic|sqrt|root|cbrt|abs|absolute|parabola|quadratic|cubic|quartic|polynomial|linear|line|slope|intercept|circle|ellipse|hyperbola|conic|cardioid|lemniscate|lissajous|rose|petal|spiral|heart|infinity|sine|cosine|tangent|wave|harmonic|oscillator|damped|decay|envelope|fourier|gaussian|bell|sigmoid|logistic|reciprocal|asymptote|polar|implicit|explicit|parametric|curve|function|equation|formula|derivative|integral|extremum|extrema|maximum|minimum|vertex|roots?|vector|field|direction|phase|portrait|pendulum|ode|differential|attractor|volterra|lotka|predator|prey|radius|amplitude|frequency|period|graph|plot)\b/gi;

/** Whether a sentence is worth a model's time. */
export function isMathPrompt(prompt: string): boolean {
    if (/[=^]|dy\/dx|vec\s*\(/i.test(prompt)) return true;
    const matches = prompt.match(MATH_INTENT_RE) ?? [];
    if (matches.length === 0) return false;
    const ambiguousOnly = matches.every((m) =>
        /^(plot|graph|line|wave|heart|root|bell|field|period|rose|function|direction|minimum|maximum)$/i.test(m)
    );
    return !ambiguousOnly || /\b(x|y|r|theta|equation|curve|math|radius|degree|petal)\b|\d/i.test(prompt);
}

/** Keeps only drawable equations; null when a model returned nothing usable. */
function clean(data: { equations?: unknown; summary?: unknown }): Translation | null {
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
export async function askEigen(prompt: string, signal: AbortSignal): Promise<Translation | null> {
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

export async function askGroq(prompt: string, signal: AbortSignal): Promise<Translation | null> {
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

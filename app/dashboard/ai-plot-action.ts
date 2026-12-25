'use server';

export interface AIPlotResult {
    equations: string[];
    summary: string;
}

const SYSTEM_PROMPT = `You are the mathematical expression compiler for EigenPlot, a C++20/WebAssembly graphing engine.
Convert the user's natural-language request into 1 to 4 valid EigenPlot expressions.

Supported EigenPlot C++ Engine Grammars:
1. Explicit functions of x: "y = exp(-0.15*x) * sin(2.5*x)" or "sin(x)/x"
2. Implicit relations in x and y: "(x^2 + y^2 - 4)^3 = x^2 * y^3" or "x^2/16 + y^2/9 = 1"
3. Polar curves in theta: "r = 4 * cos(5 * theta)"
4. 1D ODE Slope Fields: "dy/dx = x - y" or "y' = sin(x) * cos(y)"
5. 2D Autonomous Vector Fields / RK45 Phase Portraits: "vec(-y, x - 0.3*y)"

Rules:
- Use standard ASCII functions: sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, exp, ln, log10, sqrt, cbrt, abs, floor, ceil, sign.
- Constants: pi, e, tau, phi.
- Return strictly valid JSON with keys: {"equations": ["..."], "summary": "Short 1-sentence description"}.`;

const ALLOWED_MATH_TOKENS = new Set([
    'x', 'y', 'r', 't', 'theta', 'dy', 'dx', 'dt',
    'sin', 'cos', 'tan', 'csc', 'sec', 'cot',
    'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh',
    'exp', 'ln', 'log', 'log10', 'log2', 'sqrt', 'cbrt',
    'abs', 'floor', 'ceil', 'sign', 'sgn',
    'pi', 'e', 'tau', 'phi',
    'vec', 'field', 'a', 'b', 'c', 'k', 'm', 'n',
]);

function isDirectMathExpression(expr: string): boolean {
    const s = expr.trim();
    if (!s || s.length > 180) return false;
    if (!/^[a-zA-Z0-9\s+\-*/^().,'=\[\]]+$/.test(s)) return false;

    const tokens = s.match(/[a-zA-Z]+/g) ?? [];
    for (const token of tokens) {
        if (!ALLOWED_MATH_TOKENS.has(token.toLowerCase())) {
            return false;
        }
    }
    return true;
}

const MATH_INTENT_RE =
    /\b(sin|cos|tan|csc|sec|cot|asin|acos|atan|sinh|cosh|tanh|exp|exponential|ln|log|logarithm|logarithmic|sqrt|root|cbrt|abs|absolute|parabola|quadratic|cubic|quartic|polynomial|linear|line|slope|intercept|circle|ellipse|hyperbola|conic|cardioid|lemniscate|lissajous|rose|petal|spiral|heart|infinity|sine|cosine|tangent|wave|harmonic|oscillator|damped|decay|envelope|fourier|gaussian|bell|sigmoid|logistic|reciprocal|asymptote|polar|implicit|explicit|parametric|curve|function|equation|formula|derivative|integral|extremum|extrema|maximum|minimum|vertex|roots?|vector|field|direction|phase|portrait|pendulum|ode|differential|attractor|volterra|lotka|predator|prey|radius|amplitude|frequency|period|graph|plot)\b/i;

function isMathPrompt(prompt: string): boolean {
    const p = prompt.trim();
    if (!p) return false;
    if (isDirectMathExpression(p)) return true;
    if (/[=^]|dy\/dx|vec\s*\(/i.test(p)) return true;
    const matches = p.match(new RegExp(MATH_INTENT_RE.source, 'gi')) ?? [];
    if (matches.length === 0) return false;
    const ambiguousOnly = matches.every((m) =>
        /^(plot|graph|line|wave|heart|root|bell)$/i.test(m)
    );
    if (ambiguousOnly) {
        return /\b(x|y|r|theta|f\(x\)|equation|curve|function|math|radius|degree|petal)\b|\d/i.test(p);
    }
    return true;
}

function fallbackSemanticPlot(prompt: string): AIPlotResult {
    const q = prompt.toLowerCase().trim();

    if (q.includes('pendulum') || q.includes('phase portrait') || q.includes('van der pol')) {
        if (q.includes('van der pol')) {
            return {
                equations: ['vec(y, (1 - x^2) * y - x)'],
                summary: 'Van der Pol oscillator limit-cycle phase portrait integrated with RK45.',
            };
        }
        return {
            equations: ['vec(y, -sin(x) - 0.25*y)'],
            summary: 'Damped nonlinear pendulum phase portrait with RK45 streamlines.',
        };
    }

    if (q.includes('predator') || q.includes('lotka') || q.includes('volterra')) {
        return {
            equations: ['vec(x * (1.5 - 0.5*y), y * (-1 + 0.5*x))'],
            summary: 'Lotka-Volterra predator-prey autonomous vector field.',
        };
    }

    if (q.includes('vector field') || q.includes('slope field') || q.includes('direction field') || q.includes('differential')) {
        return {
            equations: ['dy/dx = sin(x) - 0.4*y', 'vec(-y, x)'],
            summary: 'Direction field with RK45 integral curves.',
        };
    }

    if (q.includes('heart')) {
        return {
            equations: ['(x^2 + y^2 - 4)^3 = 4 * x^2 * y^3'],
            summary: 'Implicit algebraic heart curve rendered via Interval Quadtree Marching Squares.',
        };
    }

    if (q.includes('damped') || q.includes('harmonic') || q.includes('envelope') || q.includes('decay')) {
        return {
            equations: [
                'y = 4 * exp(-0.2*abs(x)) * sin(2.5*x)',
                'y = 4 * exp(-0.2*abs(x))',
                'y = -4 * exp(-0.2*abs(x))',
            ],
            summary: 'Underdamped harmonic oscillator with upper and lower exponential decay envelopes.',
        };
    }

    if (q.includes('rose') || q.includes('polar') || q.includes('spiral') || q.includes('cardioid')) {
        if (q.includes('cardioid')) {
            return {
                equations: ['r = 3 * (1 - cos(theta))'],
                summary: 'Polar cardioid curve.',
            };
        }
        return {
            equations: ['r = 5 * cos(5 * theta)'],
            summary: '5-petal polar rose curve.',
        };
    }

    if (q.includes('fourier') || q.includes('square wave')) {
        return {
            equations: [
                'y = (4/pi) * (sin(x) + sin(3*x)/3 + sin(5*x)/5 + sin(7*x)/7)',
                'y = (4/pi) * sin(x)',
            ],
            summary: '4-term Fourier series approximation of a square wave alongside its fundamental harmonic.',
        };
    }

    if (q.includes('lemniscate') || q.includes('infinity') || q.includes('cassini')) {
        return {
            equations: ['(x^2 + y^2)^2 = 18 * (x^2 - y^2)'],
            summary: 'Lemniscate of Bernoulli implicit curve.',
        };
    }

    if (q.includes('gaussian') || q.includes('normal') || q.includes('bell')) {
        return {
            equations: [
                'y = 4 * exp(-0.5 * x^2)',
                'y = -4 * x * exp(-0.5 * x^2)',
            ],
            summary: 'Gaussian bell curve and its first derivative.',
        };
    }

    if (q.includes('logarithm') || q.includes('log')) {
        if (q.includes('10') || q.includes('base 10') || q.includes('common')) {
            return {
                equations: ['y = log10(x)'],
                summary: 'Base-10 logarithmic curve y = log10(x).',
            };
        }
        return {
            equations: ['y = ln(x)', 'y = log10(x)'],
            summary: 'Natural logarithm y = ln(x) and common logarithm y = log10(x).',
        };
    }

    if (q.includes('exponential') || q.includes('growth')) {
        return {
            equations: ['y = exp(x)'],
            summary: 'Exponential growth curve y = e^x.',
        };
    }

    if (q.includes('circle')) {
        return {
            equations: ['x^2 + y^2 = 16'],
            summary: 'Implicit circle of radius 4.',
        };
    }

    if (q.includes('ellipse')) {
        return {
            equations: ['x^2/16 + y^2/9 = 1'],
            summary: 'Implicit ellipse centered at the origin.',
        };
    }

    if (q.includes('hyperbola')) {
        return {
            equations: ['x^2/4 - y^2/4 = 1'],
            summary: 'Implicit hyperbola.',
        };
    }

    if (q.includes('parabola') || q.includes('quadratic')) {
        return {
            equations: ['y = x^2 - 4'],
            summary: 'Quadratic parabola y = x^2 - 4.',
        };
    }

    if (q.includes('cubic')) {
        return {
            equations: ['y = x^3 - 3*x'],
            summary: 'Cubic polynomial y = x^3 - 3x.',
        };
    }

    if (q.includes('sine') || q.includes('sin wave')) {
        return {
            equations: ['y = sin(x)'],
            summary: 'Sine wave y = sin(x).',
        };
    }

    if (q.includes('cosine') || q.includes('cos wave')) {
        return {
            equations: ['y = cos(x)'],
            summary: 'Cosine wave y = cos(x).',
        };
    }

    if (q.includes('tangent') || q.includes('tan')) {
        return {
            equations: ['y = tan(x)'],
            summary: 'Tangent curve y = tan(x).',
        };
    }

    if (q.includes('square root') || q.includes('sqrt')) {
        return {
            equations: ['y = sqrt(x)'],
            summary: 'Square root curve y = sqrt(x).',
        };
    }

    if (q.includes('absolute') || q.includes('abs')) {
        return {
            equations: ['y = abs(x)'],
            summary: 'Absolute value curve y = |x|.',
        };
    }

    if (q.includes('reciprocal') || q.includes('asymptote') || q.includes('1/x')) {
        return {
            equations: ['y = 1/x'],
            summary: 'Reciprocal hyperbola y = 1/x.',
        };
    }

    // If it looks like a natural-language sentence rather than a math expression, prompt user to set GROQ_API_KEY or type a formula
    const looksLikeProse = /\b(build|plot|graph|draw|show|make|create|find|please|a|an|the|with|for)\b/i.test(prompt);
    if (looksLikeProse) {
        return {
            equations: [],
            summary:
                'Add GROQ_API_KEY to .env for arbitrary natural-language prompts, or try a direct expression like y = ln(x).',
        };
    }

    // Only plot direct input if it is a valid math expression (reject words like "hello")
    if (isDirectMathExpression(prompt)) {
        return {
            equations: [prompt.trim()],
            summary: `Plotted ${prompt.trim()}.`,
        };
    }

    return {
        equations: [],
        summary: 'I can only plot mathematical equations, curves, and vector fields.',
    };
}

async function trySelfHostedSmallModel(prompt: string): Promise<AIPlotResult | null> {
    const baseUrl = process.env.EIGENPLOT_MODEL_URL?.trim().replace(/\/+$/, '');
    if (!baseUrl) return null;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);

    try {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
        };
        const token = process.env.EIGENPLOT_MODEL_API_KEY?.trim();
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }

        const res = await fetch(`${baseUrl}/translate`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ prompt }),
            signal: controller.signal,
        });

        if (!res.ok) {
            return null;
        }

        const data = (await res.json()) as Partial<AIPlotResult> & { rejected?: boolean };
        if (data.rejected) {
            return {
                equations: [],
                summary:
                    data.summary ||
                    'I can only plot mathematical equations, curves, and vector fields.',
            };
        }
        if (Array.isArray(data.equations) && data.equations.length > 0) {
            return {
                equations: data.equations.map((e) => String(e).trim()).filter(Boolean),
                summary: data.summary || 'Generated by EigenPlot Small Model (ONNX).',
            };
        }
    } catch {
        // Render free tier may be waking up from sleep; fall through to Groq / local fallback
    } finally {
        clearTimeout(timeout);
    }

    return null;
}

export async function generateEquationsFromPrompt(prompt: string): Promise<AIPlotResult> {
    const trimmed = prompt.trim();
    if (!trimmed) {
        return { equations: [], summary: '' };
    }

    // Gate 0: Reject off-topic non-math prompts immediately before hitting Render / Groq
    if (!isMathPrompt(trimmed)) {
        return {
            equations: [],
            summary: 'I can only plot mathematical equations, curves, and vector fields.',
        };
    }

    // Tier 1: Self-hosted quantized Flan-T5-Small ONNX service on Render Free Tier
    const selfHosted = await trySelfHostedSmallModel(trimmed);
    if (selfHosted) {
        return selfHosted;
    }

    // Tier 2: Groq LLM fallback
    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey) {
        return fallbackSemanticPlot(trimmed);
    }

    try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
                temperature: 0.15,
                response_format: { type: 'json_object' },
                messages: [
                    { role: 'system', content: SYSTEM_PROMPT },
                    { role: 'user', content: trimmed },
                ],
            }),
        });

        if (!response.ok) {
            const errBody = await response.text().catch(() => '');
            console.warn(`[EigenPlot AI] Groq returned ${response.status}: ${errBody}`);
            return fallbackSemanticPlot(trimmed);
        }

        const data = await response.json();
        const content = data?.choices?.[0]?.message?.content;
        if (!content) {
            return fallbackSemanticPlot(trimmed);
        }

        const parsed = JSON.parse(content) as Partial<AIPlotResult>;
        if (Array.isArray(parsed.equations) && parsed.equations.length > 0) {
            return {
                equations: parsed.equations.map((e) => String(e).trim()).filter(Boolean),
                summary: parsed.summary || 'Generated expressions with Groq AI.',
            };
        }
    } catch (err) {
        console.warn('[EigenPlot AI] Falling back to built-in semantic math parser:', err);
    }

    return fallbackSemanticPlot(trimmed);
}

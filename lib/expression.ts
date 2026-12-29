/**
 * Text-level helpers shared by both evaluators (WASM and mathjs), the slider
 * list and the plain-English translator. No dependencies, safe on the server.
 */

const FUNCTIONS = [
    'arcsin', 'arccos', 'arctan',
    'asinh', 'acosh', 'atanh',
    'floor', 'log10',
    'asin', 'acos', 'atan', 'sinh', 'cosh', 'tanh', 'sqrt', 'cbrt', 'ceil', 'sign', 'log2',
    'sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'exp', 'log', 'abs', 'sgn', 'min', 'max', 'mod',
    'ln',
];
const CONSTANTS = ['theta', 'tau', 'phi', 'pi'];
const NAMES = [...FUNCTIONS, ...CONSTANTS, 'vec', 'field'].sort((a, b) => b.length - a.length);
const FN = `(?:${[...FUNCTIONS].sort((a, b) => b.length - a.length).join('|')})`;

const SUPERSCRIPTS: Record<string, string> = {
    '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
    '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9',
    '⁻': '-', 'ˣ': 'x',
};

/** Index just past the bracket that closes the one at `open`, or -1. */
function closingBracket(s: string, open: number): number {
    let depth = 0;
    for (let i = open; i < s.length; i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')' && --depth === 0) return i + 1;
    }
    return -1;
}

/** `|x - 2|` → `abs(x - 2)`. A bar opens when a value is expected, otherwise it closes. */
function replaceAbsBars(s: string): string {
    if ((s.match(/\|/g)?.length ?? 0) % 2 !== 0) return s;
    let out = '';
    let open = 0;
    for (const ch of s) {
        if (ch !== '|') {
            out += ch;
            continue;
        }
        const before = out.trimEnd().slice(-1);
        if (open === 0 || before === '' || '+-*/^(,='.includes(before)) {
            out += 'abs(';
            open++;
        } else {
            out += ')';
            open--;
        }
    }
    return open === 0 ? out : s;
}

/** `sin^2(x)` → `(sin(x))^2`, `sin 2x` → `sin(2x)`: how people write it by hand. */
function bracketFunctionArguments(input: string): string {
    let s = input;
    const power = new RegExp(`(^|[^a-z])(${FN})\\s*\\^\\s*(\\d+)\\s*(?=[(a-z0-9.])`);
    for (let guard = 0; guard < 12; guard++) {
        const m = power.exec(s);
        if (!m) break;
        const start = m.index + m[1].length;
        const argStart = m.index + m[0].length;
        let end: number;
        let arg: string;
        if (s[argStart] === '(') {
            end = closingBracket(s, argStart);
            if (end < 0) break;
            arg = s.slice(argStart, end);
        } else {
            const term = /^[a-z0-9.]+/.exec(s.slice(argStart))![0];
            end = argStart + term.length;
            arg = `(${term})`;
        }
        s = `${s.slice(0, start)}(${m[2]}${arg})^${m[3]}${s.slice(end)}`;
    }
    // A bare argument is one run of factors: digits, letters and powers, no operators.
    return s.replace(
        new RegExp(`(^|[^a-z])(${FN})\\s+(?!${FN}(?![a-z]))([a-z0-9.]+(?:\\^[a-z0-9.]+)?)(?!\\s*\\()`, 'g'),
        (_all, lead: string, fn: string, arg: string) => `${lead}${fn}(${arg})`
    );
}

export function normalizeExpression(raw: string): string {
    let s = raw
        .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻ˣ]+/g, (run) => `^(${[...run].map((c) => SUPERSCRIPTS[c]).join('')})`)
        .replace(/\^\((\d+|x)\)/g, '^$1')
        .replace(/\*\*/g, '^')
        .replace(/[·×∙⋅]/g, '*')
        .replace(/÷/g, '/')
        .replace(/[−–—]/g, '-')
        .replace(/π/g, 'pi')
        .replace(/[θϑ]/g, 'theta')
        .replace(/τ/g, 'tau')
        .replace(/[φϕ]/g, 'phi')
        .replace(/[′’]/g, "'")
        .replace(/√\s*\(/g, 'sqrt(')
        .replace(/√\s*([a-zA-Z0-9.]+)/g, 'sqrt($1)')
        .toLowerCase()
        .trim();
    s = replaceAbsBars(s);
    s = s.replace(/^[a-z]\s*\(\s*x\s*\)\s*=/, 'y =');
    s = s.replace(/^r\s*\(\s*theta\s*\)\s*=/, 'r =');
    return bracketFunctionArguments(s);
}

/** Splits a run of letters the same way the C++ parser does: `xsin` → x, sin. */
function splitWord(word: string): string[] {
    const parts: string[] = [];
    let i = 0;
    while (i < word.length) {
        const name = NAMES.find((n) => word.startsWith(n, i));
        parts.push(name ?? word[i]);
        i += name?.length ?? 1;
    }
    return parts;
}

const MATHJS_ONLY = new Set(['asinh', 'acosh', 'atanh', 'min', 'max', 'mod']);

/**
 * True when an expression the WASM parser rejected calls a function that only
 * mathjs has. A half-typed "sin(" must not trigger that large download.
 */
export function needsMathjs(normalized: string): boolean {
    const opens = normalized.match(/\(/g)?.length ?? 0;
    if (opens === 0 || opens !== normalized.match(/\)/g)?.length) return false;
    return [...normalized.matchAll(/([a-z]+\d*)\s*\(/g)].some(([, word]) => {
        const last = splitWord(word).at(-1)!;
        return MATHJS_ONLY.has(last) || (word.length >= 3 && last.length === 1);
    });
}

/** Letters that act as adjustable constants, e.g. `a` and `b` in `y = a*sin(b*x)`. */
export function findParameters(raw: string): string[] {
    const s = normalizeExpression(raw);
    const isPolar = /^r\s*=/.test(s);
    const body = s.replace(/^\s*(?:dy\s*\/\s*d[xt]|y'|r|y)\s*=/, '');
    const found = new Set<string>();
    for (const word of body.match(/[a-z]+/g) ?? []) {
        for (const part of splitWord(word)) {
            if (part.length === 1 && !'xyte'.includes(part) && !(isPolar && part === 'r')) {
                found.add(part);
            }
        }
    }
    return [...found].sort();
}

/** A short, specific reason why an expression cannot be drawn. */
export function explainInvalid(raw: string): string {
    const s = normalizeExpression(raw);
    const opens = (s.match(/\(/g) ?? []).length;
    const closes = (s.match(/\)/g) ?? []).length;
    if (opens > closes) return 'Missing a closing bracket )';
    if (closes > opens) return 'Missing an opening bracket (';
    if (/[<>≤≥]/.test(s)) return 'Inequalities are not supported yet. Try = instead';
    if ((s.match(/=/g) ?? []).length > 1) return 'Use only one = sign';
    if (/[+\-*/^=(,]\s*$/.test(s)) return 'Looks unfinished. Add a value at the end';
    if (/^\s*=/.test(s)) return 'Add something before the = sign';
    if (/\(\s*\)/.test(s)) return 'Add a value inside the brackets ( )';
    const stray = s.match(/[^a-z0-9\s+\-*/^().,'=[\]{}_|]/);
    if (stray) return `Remove the character “${stray[0]}”`;
    const word = (s.match(/[a-z]+/g) ?? []).find(
        (w) => w.length >= 3 && splitWord(w).filter((p) => p.length === 1).length >= 3
    );
    if (word) return `“${word}” is not a function I know`;
    return 'I can’t read this yet. Check for missing operators';
}

/**
 * Cheap server-side check for equations written by a language model: known
 * characters and names only, balanced brackets, at most one equals sign.
 * The engine still has the final word in the browser.
 */
export function isPlausibleExpression(raw: string): boolean {
    const s = normalizeExpression(raw);
    if (!s || s.length > 300 || !/^[a-z0-9\s+\-*/^().,'=[\]]+$/.test(s)) return false;
    let depth = 0;
    for (const ch of s) {
        if (ch === '(') depth++;
        else if (ch === ')' && --depth < 0) return false;
    }
    if (depth !== 0 || (s.match(/=/g)?.length ?? 0) > 1 || /[+\-*/^=,]$/.test(s)) return false;
    return (s.match(/[a-z]+/g) ?? []).every(
        (w) => splitWord(w).filter((part) => part.length === 1).length < 4
    );
}

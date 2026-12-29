/**
 * Turns plain-English descriptions into EigenPlot equations without a model or a
 * network call. It is deliberately strict: every number and every meaningful word
 * has to be accounted for, otherwise it returns null and the caller asks the
 * language model. A confident wrong graph is worse than a slower right one.
 */
import { normalizeExpression } from '@/lib/expression';

export interface Translation {
    equations: string[];
    summary: string;
}

const NUM = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)?\s*\*?\s*pi(?:\s*/\s*\d+)?|[-+]?(?:\d+\.?\d*|\.\d+)(?:\s*/\s*\d+)?`;
const POINT = String.raw`\(\s*(${NUM})\s*,\s*(${NUM})\s*\)`;

const NUMBER_WORDS: Record<string, string> = {
    zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7',
    eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', half: '0.5',
};

/** Words that carry no mathematical meaning; anything else left over means "not sure". */
const FILLER = new Set(
    `a an the straight of with and at in on for to by is are as its it that which has have having where
     please can could you me i want need like show plot graph draw sketch render make create build
     visualize visualise display give see let us curve curves function functions equation line lines
     wave waves shape shaped graphs picture diagram simple basic standard typical classic regular
     centered centred center centre equal same axes axis plane using one from value values model
     system 2d implicit explicit polar cartesian large small big nice around about units unit
     radians x y scale approximation series portrait phase field vector slope direction streamlines
     differential solution solutions ode oscillator oscillation harmonic motion distribution type`
        .split(/\s+/)
);

/** Text with the parts already understood removed. */
class Reader {
    constructor(public text: string) {}

    take(pattern: RegExp | string): RegExpExecArray | null {
        const re = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
        const m = re.exec(this.text);
        if (m) this.text = `${this.text.slice(0, m.index)} ; ${this.text.slice(m.index + m[0].length)}`;
        return m;
    }

    has(pattern: RegExp): boolean {
        return this.take(pattern) !== null;
    }

    /** "radius 3", "radius of 3", "radius = 3", "a radius-3", "3 petals". */
    number(names: string): string | null {
        const after = this.take(`\\b(?:${names})\\b(?:\\s+(?:of|is|equals|equal to|at|by))?\\s*[=:]?\\s*(${NUM})(?![\\w.])`);
        if (after) return after[1].replace(/\s+/g, '');
        const before = this.take(`(?<![\\w.])(${NUM})[\\s-]*(?:${names})\\b`);
        return before ? before[1].replace(/\s+/g, '') : null;
    }

    point(lead: string): [string, string] | null {
        const m =
            this.take(`\\b(?:${lead})\\b(?:\\s+(?:is|at|of|the point|point))*\\s*=?\\s*${POINT}`) ??
            this.take(`\\b(?:${lead})\\b(?:\\s+at)?\\s+(?:the\\s+)?origin\\b`);
        if (!m) return null;
        return m[1] === undefined ? ['0', '0'] : [m[1].replace(/\s+/g, ''), m[2].replace(/\s+/g, '')];
    }

    get finished(): boolean {
        if (/\d/.test(this.text)) return false;
        return (this.text.match(/[a-z]+/g) ?? []).every((w) => FILLER.has(w));
    }
}

/** Value of a number as written: "3", "-1/2", "2pi", "pi/4". */
function value(n: string): number {
    const m = /^([-+]?)(\d*\.?\d*)\*?(pi)?(?:\/(\d+))?$/.exec(n);
    if (!m) return NaN;
    const base = m[2] ? Number(m[2]) : 1;
    return (m[1] === '-' ? -1 : 1) * base * (m[3] ? Math.PI : 1) / (m[4] ? Number(m[4]) : 1);
}

const fmt = (n: number): string => {
    for (let d = 1; d <= 12; d++) {
        if (d > 1 && Math.abs(n * d - Math.round(n * d)) < 1e-9 && !Number.isInteger(n * 100)) {
            return `(${Math.round(n * d)}/${d})`;
        }
    }
    return String(Number(n.toFixed(6)));
};
const bare = (n: string): string => n.replace(/^\+/, '');
/** " + 3" or " - 3", or nothing for zero. */
const plus = (n: string): string => {
    if (value(n) === 0) return '';
    return n.startsWith('-') ? ` - ${n.slice(1)}` : ` + ${bare(n)}`;
};
const minus = (n: string): string => plus(n.startsWith('-') ? n.slice(1) : `-${bare(n)}`);
/** "(v - h)", or just "v" when h is zero. */
const shift = (v: string, h: string): string => (value(h) === 0 ? v : `(${v}${minus(h)})`);
/** Coefficient in front of a product: "", "-", "3*", "(1/2)*". */
const times = (n: string): string => {
    const v = value(n);
    if (v === 1) return '';
    if (v === -1) return '-';
    return `${n.includes('/') ? `(${bare(n)})` : bare(n)}*`;
};
const squared = (n: string): string => fmt(value(n) ** 2);

/** Moves such as "shifted right by 2 and down 1". */
function readShift(r: Reader): { h: string; k: string } {
    let h = 0;
    let k = 0;
    let hText = '0';
    let kText = '0';
    const verb = String.raw`(?:(?:shifted|moved|translated|offset|displaced)\s+)?`;
    for (let i = 0; i < 4; i++) {
        const m =
            r.take(`${verb}\\b(?:to\\s+the\\s+)?(right|left|up|down|upwards?|downwards?)\\s+(?:by\\s+)?(${NUM})(?:\\s+units?)?(?![\\w.])`) ??
            r.take(`${verb}(?:by\\s+)?(?<![\\w.])(${NUM})(?:\\s+units?)?\\s+(?:to\\s+the\\s+)?(right|left|upwards?|up|downwards?|down)\\b`);
        if (!m) break;
        const isWord = /^[rlud]/.test(m[1]);
        const direction = isWord ? m[1] : m[2];
        const amount = (isWord ? m[2] : m[1]).replace(/\s+/g, '');
        const negative = direction.startsWith('l') || direction.startsWith('d');
        const signed = negative ? (amount.startsWith('-') ? amount.slice(1) : `-${amount}`) : amount;
        if (/^[rl]/.test(direction)) [h, hText] = [h + value(signed), signed];
        else [k, kText] = [k + value(signed), signed];
    }
    const plain = r.take(`\\b(?:shifted|moved|translated)\\s+(?:horizontally\\s+)?by\\s+(${NUM})(?![\\w.])`);
    if (plain) hText = plain[1].replace(/\s+/g, '');
    return { h: hText, k: kText };
}

const flipped = (r: Reader) =>
    r.has(/\b(?:upside[\s-]*down|inverted|flipped|reflected|negative|open(?:s|ing)?\s+down(?:wards?)?|downwards?|concave down)\b/);

const negate = (n: string) => (n.startsWith('-') ? n.slice(1) : `-${bare(n)}`);

/** How fast the argument of a periodic function grows, from a frequency or a period. */
function readRate(r: Reader): string {
    const period = r.number('period|wavelength');
    if (period) {
        const p = value(period);
        if (period.includes('pi')) return fmt((2 * Math.PI) / p);
        return Number.isInteger(p / 2) ? (p === 2 ? 'pi' : `pi/${p / 2}`) : `2*pi/${bare(period)}`;
    }
    return r.number('angular frequency|frequency|freq|omega') ?? '1';
}

/** `keepKeyword` rules read the keyword themselves, because a number is attached to it. */
type Rule = [keyword: RegExp, build: (r: Reader) => Translation | null, keepKeyword?: 'keepKeyword'];
const one = (equation: string, summary: string): Translation => ({ equations: [equation], summary });

/** y = A f(B (x - h)) + k for the functions people transform by name. */
function transformed(name: string, make: (u: string) => string, periodic = false) {
    return (r: Reader): Translation => {
        const rate = periodic ? readRate(r) : r.number('steepness|rate|factor') ?? '1';
        let amplitude = r.number('amplitude|height|units? (?:tall|high)|scale(?:d by)?|stretched by') ?? '1';
        const phase = periodic ? r.number('phase(?:\\s+shift)?') : null;
        if (flipped(r)) amplitude = negate(amplitude);
        const moved = readShift(r);
        const [h, k] = [phase ?? moved.h, moved.k];
        // Inside a function call the shift needs no brackets of its own
        const u = value(rate) === 1 ? `x${minus(h)}` : `${times(rate)}${shift('x', h)}`;
        return one(`y = ${times(amplitude)}${make(u)}${plus(k)}`, `${name}.`);
    };
}

function readRoots(r: Reader): string[] | null {
    const m = r.take(
        `\\b(?:roots?|zeros?|zeroes|x-intercepts?|(?:crossing|crosses|cutting)\\s+(?:the\\s+)?x[\\s-]*axis)\\b(?:\\s+(?:at|of|are|is|x\\s*=))*\\s*[=:]?\\s*((?:${NUM})(?:\\s*(?:,\\s*and|,|and|&)\\s*(?:${NUM}))*)(?![\\w.])`
    );
    return m ? m[1].match(new RegExp(NUM, 'g'))!.map((n) => n.replace(/\s+/g, '')) : null;
}

function polynomialFromRoots(r: Reader, roots: string[]): Translation {
    let a = r.number('leading coefficient|scale') ?? '1';
    if (flipped(r)) a = negate(a);
    const factors = roots.map((root) => (value(root) === 0 ? 'x' : shift('x', root)));
    return one(`y = ${times(a)}${factors.join('*')}`, `Polynomial with roots ${roots.join(', ')}.`);
}

function readAxes(r: Reader): [string, string] | null {
    const pair = r.take(
        `\\b(?:semi[\\s-]*axes|semiaxes|radii)\\b(?:\\s+(?:of|are|lengths?))*\\s*(${NUM})\\s*(?:,|and|by|x)\\s*(${NUM})(?![\\w.])`
    );
    if (pair) return [pair[1].trim(), pair[2].trim()];
    const width = r.number('width|wide|major axis');
    const height = r.number('height|tall|high|minor axis');
    if (width && height) return [fmt(value(width) / 2), fmt(value(height) / 2)];
    const a = r.take(`\\ba\\s*=\\s*(${NUM})(?![\\w.])`);
    const b = r.take(`\\bb\\s*=\\s*(${NUM})(?![\\w.])`);
    return a && b ? [a[1].trim(), b[1].trim()] : null;
}

const CENTER = 'centered|centred|center|centre|centered at|with center';
const at = ([h, k]: [string, string]) =>
    value(h) === 0 && value(k) === 0 ? '' : `, center (${bare(h)}, ${bare(k)})`;

function conic(name: string, sign: '+' | '-', a0: string, b0: string) {
    return (r: Reader): Translation => {
        const center = r.point(CENTER) ?? ['0', '0'];
        const [a, b] = readAxes(r) ?? [a0, b0];
        return one(
            `${shift('x', center[0])}^2/${squared(a)} ${sign} ${shift('y', center[1])}^2/${squared(b)} = 1`,
            `${name} with semi-axes ${a} and ${b}${at(center)}.`
        );
    };
}

function line(r: Reader): Translation | null {
    const flat = r.take(`\\bhorizontal\\b(?:.*?)(?:\\by\\s*=\\s*|\\bat\\s+|\\bthrough\\s+)(${NUM})(?![\\w.])`);
    if (flat) return one(`y = ${bare(flat[1])}`, 'Horizontal line.');
    const upright = r.take(`\\bvertical\\b(?:.*?)(?:\\bx\\s*=\\s*|\\bat\\s+|\\bthrough\\s+)(${NUM})(?![\\w.])`);
    if (upright) return one(`x = ${bare(upright[1])}`, 'Vertical line.');

    const other = r.take(/\b(parallel|perpendicular|normal)\s+to\s+(?:the\s+line\s+)?y\s*=\s*([-\d./\s]*)\*?\s*x(?:\s*[-+]\s*[\d.]+)?/);
    if (other) {
        const written = other[2].replace(/\s+/g, '');
        const m0 = written === '' ? 1 : written === '-' ? -1 : value(written);
        const m = other[1] === 'parallel' ? m0 : -1 / m0;
        const q = r.point('(?:passing|passes|going|goes)?\\s*through') ?? ['0', '0'];
        if (!Number.isFinite(m)) return null;
        return one(`y = ${times(fmt(m))}x${plus(fmt(value(q[1]) - m * value(q[0])))}`, `Line ${other[1]} to the one given.`);
    }

    const slope = r.number('slope|gradient|steepness');
    const crossing = r.number(
        'y[\\s-]*intercept|intercept|(?:crossing|crosses|cutting|intersecting)\\s+(?:the\\s+)?y[\\s-]*axis'
    );
    const through = '(?:passing|passes|going|goes|drawn)?\\s*(?:through|containing|joining|connecting|between)(?:\\s+(?:the\\s+)?points?)?';
    const p = r.point(through);
    const second = p && r.take(`(?:and|,|to)\\s*${POINT}`);
    if (p && second) {
        const [x1, y1, x2, y2] = [p[0], p[1], second[1], second[2]].map((n) => value(n.replace(/\s+/g, '')));
        if (x1 === x2) return one(`x = ${fmt(x1)}`, 'Vertical line through both points.');
        const m = (y2 - y1) / (x2 - x1);
        return one(`y = ${times(fmt(m))}x${plus(fmt(y1 - m * x1))}`, 'Line through both points.');
    }
    if (!slope) return null;
    if (p) {
        const b = value(p[1]) - value(slope) * value(p[0]);
        return one(`y = ${times(slope)}x${plus(fmt(b))}`, `Line with slope ${slope} through (${p.join(', ')}).`);
    }
    return one(`y = ${times(slope)}x${plus(crossing ?? '0')}`, `Line with slope ${slope}.`);
}

const RULES: Rule[] = [
    // ---- fields and differential equations
    [/\bpendulum\b/, (r) => {
        const undamped = r.has(/\b(?:undamped|frictionless|no damping|without (?:damping|friction))\b/);
        const c = r.number('damping|friction') ?? '0.25';
        r.has(/\bdamped\b|\bnon-?linear\b/);
        return undamped
            ? one('vec(y, -sin(x))', 'Undamped pendulum: angle across, speed up.')
            : one(`vec(y, -sin(x) - ${c}*y)`, 'Damped pendulum: angle across, speed up.');
    }],
    [/\bvan\s*der\s*pol\b/, (r) => {
        const mu = r.number('mu|μ|damping') ?? '1';
        r.has(/\blimit[\s-]cycle\b/);
        return one(`vec(y, ${times(mu)}(1 - x^2)*y - x)`, `Van der Pol oscillator, mu = ${mu}.`);
    }],
    [/\b(?:lotka(?:[\s-]*volterra)?|predator[\s-]*(?:and\s*)?prey)\b/, (r) => {
        r.has(/\bpredator[\s-]*prey\b/);
        return one('vec(x*(1.5 - 0.5*y), y*(-1 + 0.5*x))', 'Predator-prey model: prey across, predators up.');
    }],
    [/\b(?:simple\s+)?harmonic\s+oscillator\b(?=.*\b(?:phase|field)\b)/, (r) => {
        const c = r.number('damping|friction') ?? (r.has(/\bdamped\b/) ? '0.25' : null);
        r.has(/\b(?:undamped|damped)\b/);
        return one(c ? `vec(y, -x - ${c}*y)` : 'vec(y, -x)', 'Harmonic oscillator: position across, speed up.');
    }],
    [/\bsaddle(?:\s+point)?\b/, () => one('vec(x, -y)', 'Saddle point vector field.')],
    [/\b(?:rotat\w*|circular|swirling|vortex)(?=.*\bfield\b)/, (r) => {
        const clockwise = r.has(/(?<!counter)(?<!anti)(?<!counter-)(?<!anti-)\bclockwise\b/);
        r.has(/\b(?:rotat\w*|(?:counter|anti)-?clockwise)\b/);
        return clockwise
            ? one('vec(y, -x)', 'Clockwise rotating field.')
            : one('vec(-y, x)', 'Rotating field.');
    }],

    // ---- named polar and implicit curves
    [/\brose\b|\bpetals?\b/, (r) => {
        const n = Number(r.number('petals?|petaled|petalled') ?? r.number('leaf|leaves|leaved') ?? 5);
        r.has(/\brose\b/);
        const size = r.number('radius|size|amplitude|length') ?? '4';
        if (!Number.isInteger(n) || n < 1 || n > 60) return null;
        // cos(k t) has k petals for odd k but 2k for even k
        const k = n % 2 ? n : n / 2;
        const wave = n % 4 === 2 ? `abs(cos(${k}*theta))` : `cos(${k}*theta)`;
        return one(`r = ${times(size)}${wave}`, `Rose with ${n} petals.`);
    }, 'keepKeyword'],
    [/\bcardioid\b/, (r) => {
        const a = r.number('radius|size|scale') ?? '2';
        return one(`r = ${times(a)}(1 - cos(theta))`, 'Cardioid.');
    }],
    [/\blima[cç]on\b/, () => one('r = 2 + 3*cos(theta)', 'Limaçon with an inner loop.')],
    [/\bspiral\b/, (r) => {
        r.has(/\barchimede(?:an|s)\b/);
        if (r.has(/\b(?:logarithmic|log|golden|exponential)\b/)) {
            return one('r = 0.2*exp(0.15*theta)', 'Logarithmic spiral.');
        }
        const a = r.number('spacing|scale|rate|growth') ?? '0.3';
        return one(`r = ${times(a)}theta`, 'Archimedean spiral.');
    }],
    [/\bheart(?:[\s-]*shaped?)?\b/, () => one('(x^2 + y^2 - 4)^3 = 4*x^2*y^3', 'Heart curve.')],
    [/\b(?:lemniscate(?:\s+of\s+bernoulli)?|infinity(?:\s+(?:symbol|sign))?|figure[\s-]*(?:8|eight))\b/, (r) => {
        r.has(/\binfinity(?:\s+(?:symbol|sign))?\b/);
        return one('(x^2 + y^2)^2 = 18*(x^2 - y^2)', 'Lemniscate (infinity curve).');
    }],
    [/\bcircles?\b/, (r) => {
        const isUnit = r.has(/\bunit\b(?!s)/);
        const center = r.point(CENTER) ?? r.point('at|around') ?? ['0', '0'];
        const edge = r.point('passing through|passes through|going through|goes through|through|containing');
        if (edge) {
            const r2 = fmt((value(edge[0]) - value(center[0])) ** 2 + (value(edge[1]) - value(center[1])) ** 2);
            return one(
                `${shift('x', center[0])}^2 + ${shift('y', center[1])}^2 = ${r2}`,
                `Circle through (${edge.join(', ')})${at(center)}.`
            );
        }
        const diameter = r.number('diameter');
        const radius = r.number('radius|radii|r') ?? (diameter ? fmt(value(diameter) / 2) : isUnit ? '1' : '4');
        return one(
            `${shift('x', center[0])}^2 + ${shift('y', center[1])}^2 = ${squared(radius)}`,
            `Circle, radius ${radius}${at(center)}.`
        );
    }],
    [/\bellipses?\b|\boval\b/, conic('Ellipse', '+', '4', '3')],
    [/\breciprocal\b|\b(?:1|one)\s*(?:\/|over)\s*x\b(?!\s*(?:\^|squared|cubed))/, (r) => {
        r.has(/\bhyperbola\b/);
        r.has(/\bvertical\b/);
        r.has(/\basymptotes?\b/);
        const { h, k } = readShift(r);
        return one(`y = 1/${shift('x', h)}${plus(k)}`, 'Reciprocal function.');
    }],
    [/\bhyperbolas?\b/, conic('Hyperbola', '-', '2', '2')],

    // ---- distributions and waves
    [/\bnormal\s+(?:distribution|curve)\b/, (r) => {
        r.has(/\bstandard\b(?!\s*dev)/);
        const s = r.number('standard deviation|std(?:\\.| dev)?|sigma|sd|σ') ?? '1';
        const m = r.number('mean|average|mu|μ') ?? '0';
        return one(
            `y = exp(-${shift('x', m)}^2/${fmt(2 * value(s) ** 2)})/(${times(s)}sqrt(2*pi))`,
            `Normal distribution, mean ${m}, standard deviation ${s}.`
        );
    }],
    [/\bgaussian\b|\bbell(?:[\s-]*(?:curve|shaped))?\b/, (r) => {
        r.has(/\bbell(?:[\s-]*(?:curve|shaped))?\b/);
        const s = r.number('standard deviation|sigma|std|width|σ') ?? '1';
        const m = r.number('mean|centered at|centred at|center|mu') ?? '0';
        const a = r.number('amplitude|height|peak') ?? '1';
        return one(`y = ${times(a)}exp(-${shift('x', m)}^2/${fmt(2 * value(s) ** 2)})`, 'Bell curve.');
    }],
    [/\bsigmoid\b|\blogistic\b/, (r) => {
        r.has(/\blogistic\b/);
        const k = r.number('steepness|slope|rate|k') ?? '1';
        const { h, k: up } = readShift(r);
        return one(`y = 1/(1 + exp(-${times(k)}${shift('x', h)}))${plus(up)}`, 'Sigmoid (logistic) curve.');
    }],
    [/\bfourier\b/, (r) => {
        r.has(/\bsquare\b/);
        const n = Number(r.number('terms?|harmonics?') ?? 4);
        if (!Number.isInteger(n) || n < 1 || n > 12) return null;
        const terms = Array.from({ length: n }, (_, i) => (i ? `sin(${2 * i + 1}*x)/${2 * i + 1}` : 'sin(x)'));
        return one(`y = (4/pi)*(${terms.join(' + ')})`, `Fourier series of a square wave, ${n} terms.`);
    }],
    [/\bsquare\s+wave\b/, transformed('Square wave', (u) => `sign(sin(${u}))`, true)],
    [/\bsaw[\s-]*tooth\b/, transformed('Sawtooth wave', (u) => `(2/pi)*atan(tan((${u})/2))`, true)],
    [/\btriang(?:le|ular)\s+wave\b/, transformed('Triangle wave', (u) => `(2/pi)*asin(sin(${u}))`, true)],
    [/\b(?:damped|decaying|dampened|dying)\b(?=.*\b(?:sin|cos|sine|cosine|wave|harmonic|oscillat\w*|vibration)\b)/, (r) => {
        const wave = r.has(/\bcos(?:ine)?\b/) ? 'cos' : 'sin';
        r.has(/\bsin(?:e)?\b/);
        const envelope = r.has(/\b(?:decay\s+)?envelopes?\b/);
        const b = r.number('decay(?:ing)?(?: rate| constant| factor)?|damping(?: ratio| factor)?|rate') ?? '0.2';
        const w = readRate(r);
        const a = r.number('amplitude|height') ?? '4';
        const rate = w === '1' ? '2.5' : w;
        r.has(/\b(?:decay|upper|lower|both|exponential|vibration)\b/);
        const fade = `${times(a)}exp(-${times(b)}abs(x))`;
        const equations = [`y = ${fade}*${wave}(${times(rate)}x)`];
        if (envelope) equations.push(`y = ${fade}`, `y = -${fade}`);
        return { equations, summary: envelope ? 'Damped wave with its envelope.' : 'Damped wave.' };
    }],
    [/\bsinc\b/, () => one('y = sin(x)/x', 'Sinc function.')],

    // ---- lines and polynomials
    [/\bparabolas?\b|\bquadratics?\b/, (r) => {
        r.has(/\b(?:parabola|quadratic|polynomial)\b/);
        const roots = readRoots(r);
        if (roots) return roots.length <= 2 ? polynomialFromRoots(r, roots) : null;
        const sideways = r.has(/\b(?:sideways|sidewards|horizontal|open(?:s|ing)?\s+(?:to\s+the\s+)?right)\b/);
        const left = r.has(/\bopen(?:s|ing)?\s+(?:to\s+the\s+)?left\b/);
        const [h, k] = r.point('vertex|vertex at|turning point|centered|centered at') ?? ['0', '0'];
        r.has(/\bopen(?:s|ing)?\s+up(?:wards?)?\b/);
        let a = r.number('scale|leading coefficient|stretch(?:ed by)?|a') ?? '1';
        const through = r.point('passing through|passes through|going through|goes through|through');
        if (sideways || left) {
            return one(`x = ${times(left ? '-1' : a)}${shift('y', k)}^2${plus(h)}`, 'Sideways parabola.');
        }
        if (through) {
            const dx = value(through[0]) - value(h);
            if (dx === 0) return null;
            a = fmt((value(through[1]) - value(k)) / dx ** 2);
        } else if (flipped(r)) a = negate(a);
        const moved = readShift(r);
        const [hh, kk] = [value(moved.h) ? moved.h : h, value(moved.k) ? moved.k : k];
        return one(`y = ${times(a)}${shift('x', hh)}^2${plus(kk)}`, `Parabola, vertex (${bare(hh)}, ${bare(kk)}).`);
    }],
    [/\b(?:cubic|quartic|quintic|polynomial)\b/, (r) => {
        const cubic = r.has(/\bcubic\b/);
        r.has(/\b(?:quartic|quintic|polynomial)\b/);
        const roots = readRoots(r);
        if (roots) return polynomialFromRoots(r, roots);
        r.has(/\broots?\b/);
        return cubic ? one('y = x^3 - 3*x', 'Cubic with three roots.') : null;
    }, 'keepKeyword'],
    [/\bline\b(?!\s*integral)/, line, 'keepKeyword'],

    // ---- functions by name, with optional amplitude, period and shifts
    [/\bsec(?:ant)?\b/, transformed('Secant', (u) => `sec(${u})`, true)],
    [/\b(?:csc|cosecant)\b/, transformed('Cosecant', (u) => `csc(${u})`, true)],
    [/\bcot(?:angent)?\b/, transformed('Cotangent', (u) => `cot(${u})`, true)],
    [/\b(?:hyperbolic\s+tan(?:gent)?|tanh)\b/, transformed('Hyperbolic tangent', (u) => `tanh(${u})`)],
    [/\b(?:hyperbolic\s+cos(?:ine)?|cosh|catenary)\b/, transformed('Hyperbolic cosine', (u) => `cosh(${u})`)],
    [/\b(?:hyperbolic\s+sin(?:e)?|sinh)\b/, transformed('Hyperbolic sine', (u) => `sinh(${u})`)],
    [/\b(?:arc\s*sin(?:e)?|inverse\s+sin(?:e)?)\b/, transformed('Arcsine', (u) => `asin(${u})`)],
    [/\b(?:arc\s*cos(?:ine)?|inverse\s+cos(?:ine)?)\b/, transformed('Arccosine', (u) => `acos(${u})`)],
    [/\b(?:arc\s*tan(?:gent)?|inverse\s+tan(?:gent)?)\b/, transformed('Arctangent', (u) => `atan(${u})`)],
    [/\b(?:sin|sine|sinusoid(?:al)?)\b/, transformed('Sine wave', (u) => `sin(${u})`, true)],
    [/\b(?:cos|cosine)\b/, transformed('Cosine wave', (u) => `cos(${u})`, true)],
    [/\b(?:tan|tangent)\b/, transformed('Tangent', (u) => `tan(${u})`, true)],
    [/\bexponential\b/, (r) => {
        const decay = r.has(/\bdecay(?:ing)?\b/);
        r.has(/\bgrowth\b|\bgrowing\b/);
        const rate = r.number('rate|constant|k');
        const base = r.number('base');
        const a = r.number('amplitude|initial value|starting at') ?? '1';
        const { h, k } = readShift(r);
        const u = shift('x', h);
        if (base) return one(`y = ${times(a)}${bare(base)}^${decay ? `(-${u})` : u}${plus(k)}`, 'Exponential curve.');
        let c = rate ?? '1';
        if (decay && value(c) > 0) c = negate(c);
        return one(`y = ${times(a)}exp(${times(c)}${u})${plus(k)}`, decay ? 'Exponential decay.' : 'Exponential growth.');
    }],
    [/\b(?:common\s+log(?:arithm)?|log(?:arithm(?:ic)?)?(?:\s+function|\s+curve|\s+graph)?\s*(?:in\s+)?base[\s-]*(?:10|ten)|base[\s-]*(?:10|ten)\s+log(?:arithm(?:ic)?)?)\b/, transformed('Base-10 logarithm', (u) => `log10(${u})`)],
    [/\b(?:log(?:arithm)?\s+base[\s-]*2|base[\s-]*2\s+log(?:arithm)?|binary\s+log(?:arithm)?)\b/, transformed('Base-2 logarithm', (u) => `log2(${u})`)],
    [/\b(?:natural\s+log(?:arithm(?:ic)?)?|ln|logarithm(?:ic)?|log)\b/, transformed('Natural logarithm', (u) => `ln(${u})`)],
    [/\b(?:square\s+root|sqrt)\b/, transformed('Square root', (u) => `sqrt(${u})`)],
    [/\b(?:cube\s+root|cbrt)\b/, transformed('Cube root', (u) => `cbrt(${u})`)],
    [/\babsolute(?:\s+value)?\b|\bv[\s-]shaped\b/, (r) => {
        r.has(/\bv[\s-]shaped\b/);
        return transformed('Absolute value', (u) => `abs(${u})`)(r);
    }],
    [/\b(?:floor|step|staircase)\b/, transformed('Step function', (u) => `floor(${u})`)],
    [/\bceiling\b/, transformed('Ceiling function', (u) => `ceil(${u})`)],
];

// ---- equations, typed or spoken

const MATH_WORD =
    /^(?:x|y|r|t|e|pi|tau|phi|theta|dy|dx|dt|vec|field|[abckmn]|a?(?:sin|cos|tan)h?|arc(?:sin|cos|tan)|sec|csc|cot|exp|ln|log(?:2|10)?|sqrt|cbrt|abs|floor|ceil|sign|sgn|min|max|mod)$/;

function isFormula(s: string): boolean {
    if (!s || !/^[a-z0-9\s+\-*/^().,'=[\]|]+$/.test(s)) return false;
    if (s.includes(',') && !/\b(?:vec|field|min|max|mod)\s*\(|^\[|^\(.*,.*\)$/.test(s)) return false;
    // "x y" with a space between words is prose, not a product
    if (/[a-z]{2,}\s+[a-z]{2,}/.test(s.replace(/\b(?:sin|cos|tan|ln|log|sqrt|exp)\s+/g, ''))) return false;
    let depth = 0;
    for (const ch of s) {
        if (ch === '(') depth++;
        if (ch === ')' && --depth < 0) return false;
    }
    if (depth !== 0 || /[+\-*/^=,]\s*$/.test(s) || /^\s*[*/^=,)]/.test(s)) return false;
    const words = s.match(/[a-z]+(?:10|2)?(?=[^a-z0-9]|$)|[a-z]+/g) ?? [];
    const known = words.every(
        (w) => MATH_WORD.test(w) || /^(?:pi|theta|x|y)+(?:sin|cos|tan|exp|ln|sqrt|e)?$/.test(w)
    );
    return known && /[xyrt]|theta/.test(s);
}

const SPOKEN: [RegExp, string][] = [
    [/\by\s+prime\b/g, "y'"],
    [/\bdy\s*(?:by|over)\s*dx\b/g, 'dy/dx'],
    [/^\s*y\s+is\b/g, 'y ='],
    [/\b(?:is\s+)?equals?(?:\s+to)?\b/g, '='],
    [/\bsquared\b/g, '^2'],
    [/\bcubed\b/g, '^3'],
    [/\b(?:raised\s+)?to\s+the\s+power(?:\s+of)?\b|\b(?:raised\s+)?to\s+the\b/g, '^'],
    [/\b(?:multiplied\s+by|times)\b/g, '*'],
    [/\b(?:divided\s+by|over)\b/g, '/'],
    [/\b(?:plus|added\s+to)\b/g, '+'],
    [/\b(?:minus|negative)\b/g, '-'],
    [/\b(?:the\s+)?(?:natural\s+log(?:arithm)?|ln|log)(?:\s+of)?\b(?!\s*\(|\s+base)/g, 'ln '],
    [/\b(?:the\s+)?log(?:arithm)?\s+base\s+10\s+of\b/g, 'log10'],
    [/\b(?:the\s+)?log(?:arithm)?\s+base\s+2\s+of\b/g, 'log2'],
    [/\b(?:the\s+)?(?:arc\s*|inverse\s+)(sin|cos|tan)(?:e|ine|gent)?(?:\s+of)?\b/g, 'a$1'],
    [/\b(?:the\s+)?hyperbolic\s+(sin|cos|tan)(?:e|ine|gent)?(?:\s+of)?\b/g, '$1h'],
    [/\b(?:the\s+)?(?:sine|sin)(?:\s+of)?\b/g, 'sin'],
    [/\b(?:the\s+)?(?:cosine|cos)(?:\s+of)?\b/g, 'cos'],
    [/\b(?:the\s+)?(?:tangent|tan)(?:\s+of)?\b/g, 'tan'],
    [/\b(?:the\s+)?(?:secant)(?:\s+of)?\b/g, 'sec'],
    [/\b(?:the\s+)?(?:exponential\s+of|exp\s+of)\b/g, 'exp'],
    [/\b(?:the\s+)?(?:floor)\s+of\b/g, 'floor'],
    [/\b(?:the\s+)?(?:ceiling)\s+of\b/g, 'ceil'],
];

/** "three x squared plus two x minus one" → "3 x^2 + 2 x - 1". Null when words remain. */
function fromSpoken(text: string): string | null {
    let s = text;
    // Roots and bars reach to the end when the rest is plain arithmetic: "square root of x plus 4"
    const simpleTail = String.raw`(x(?:\s+(?:squared|cubed))?(?:\s*(?:plus|minus|\+|-)\s*[\d.]+)?)(?=\s*$)`;
    const term = String.raw`(\d*\.?\d*\s*[a-z](?:\s+(?:squared|cubed))?)`;
    for (const [name, call] of [
        ['(?:square\\s+)?root(?:\\s+of)?', 'sqrt'],
        ['cube\\s+root(?:\\s+of)?', 'cbrt'],
        ['absolute\\s+value(?:\\s+of)?', 'abs'],
    ].reverse()) {
        s = s
            .replace(new RegExp(`\\b(?:the\\s+)?${name}\\s+${simpleTail}`, 'g'), `${call}($1)`)
            .replace(new RegExp(`\\b(?:the\\s+)?${name}\\s+${term}\\b`, 'g'), `${call}($1)`);
    }
    for (const [pattern, replacement] of SPOKEN) s = s.replace(pattern, replacement);
    s = s.replace(/\s+/g, ' ').replace(/\s*\^\s*/g, '^').trim();
    // "sin^2 x" and "sin x^2" are bracketed by normalizeExpression; exponents need it here
    s = s.replace(/\^-\s*([a-z0-9.]+(?:\^\d+)?)/g, '^(-$1)').replace(/\^([a-z](?:\^\d+))/g, '^($1)');
    const formula = normalizeExpression(s);
    return isFormula(formula) ? formula : null;
}

const LEAD =
    /^(?:(?:please|can|could|would|you|i|want|to|need|like|show|me|plot|graph|draw|sketch|render|make|create|build|visuali[sz]e|display|give|let's|lets|see|compare|the|of|a|an|function|equation|curve|graphs?|for|us|slope field|direction field|vector field|phase portrait|(?:first[\s-]order\s+)?(?:differential equation|ode)|with|by|(?:line|parabola|circle|ellipse|hyperbola|spiral|polar)(?=\s+(?:[xyr]\b|[fgh]\s*\(|\()))\b[\s:]*)+/;

function asEquation(formula: string): string {
    const s = formula.trim();
    if (/[=]|^vec\s*\(|^field\s*\(|^\[/.test(s)) return s;
    if (/theta/.test(s)) return `r = ${s}`;
    return /(^|[^a-z])y([^a-z]|$)/.test(s) ? s : `y = ${s}`;
}

const SHAPE_WORD = /\b(?:line|parabola|circle|ellipse|hyperbola|spiral|rose|cardioid|quadratic|cubic|whose|called|given|defined|described|graph)\b/g;

/** "a circle whose equation is x^2 + y^2 = 49": the words add nothing to the equation. */
function embeddedEquation(text: string): string | null {
    const m = /^([a-z\s:,]*?)\s*((?:\b[xyr]\b|\b[fgh]\s*\(|\bdy\s*\/|\(|\d)[^a-z]*(?:.*)=.*)$/.exec(text);
    if (!m) return null;
    const words = m[1].replace(SHAPE_WORD, ' ').match(/[a-z]+/g) ?? [];
    return words.every((w) => FILLER.has(w)) ? fromSpoken(m[2]) : null;
}

function translateOne(text: string, allowTrivial: boolean, lenient = false): Translation | null {
    const field = /\b(?:vector\s+field|field|phase\s+portrait)\b(?:\s+(?:of|for|with|f\s*=))*\s*(\([^()]*(?:\([^()]*\)[^()]*)*,.*\))$/.exec(text);
    if (field && isFormula(field[1])) return one(`vec${field[1]}`, 'Vector field.');
    const core = text.replace(LEAD, '').trim() || text;
    const embedded = embeddedEquation(text);
    if (embedded) return one(embedded, `Plotted ${embedded}.`);
    const formula = fromSpoken(core);
    const isPoint = formula !== null && /^\(.*,.*\)$/.test(formula);
    if (formula && !isPoint && (allowTrivial || /[\d+\-*/^=(]/.test(formula))) {
        const equation = asEquation(formula);
        return one(equation, `Plotted ${equation}.`);
    }
    for (const [keyword, build, keepKeyword] of RULES) {
        if (!keyword.test(text)) continue;
        const r = new Reader(text);
        if (!keepKeyword) r.take(keyword);
        const result = build(r);
        if (result && r.finished) return result;
        if (result && lenient) {
            const ignored = r.text.replace(/[;\s]+/g, ' ').trim();
            return { ...result, summary: `${result.summary} I did not understand “${ignored}”, so check it matches.` };
        }
        if (/petal|circle|parabola|pendulum/.test(keyword.source)) return null; // recognised, but not fully understood
    }
    return null;
}

/**
 * @param lenient Last resort when no model answered: draw the shape that was recognised
 * and say in the summary which words were ignored.
 */
export function translateLocally(prompt: string, lenient = false): Translation | null {
    const text = prompt
        .toLowerCase()
        .replace(/[−–—]/g, '-')
        .replace(/π/g, 'pi')
        .replace(/θ/g, 'theta')
        .replace(/²/g, '^2')
        .replace(/³/g, '^3')
        .replace(/[?!"“”]|\.(?=\s|$)/g, ' ')
        .replace(/\b(\w+)\b/g, (w) => NUMBER_WORDS[w] ?? w)
        .replace(/\s+/g, ' ')
        .trim();
    if (!text || text.length > 300) return null;

    // "y = x^2 and y = 2x", "sine and cosine": several graphs, if every part stands alone
    const pieces = text
        .replace(/\s+(?:on|in)\s+(?:the\s+same|one|a\s+single)\s+(?:graph|plot|axes|picture)\b|\btogether\b/g, '')
        .split(/\s+(?:and|vs\.?|versus|against|along\s*with)\s+|\s*;\s*|,\s+(?![^(]*\))/)
        .map((s) => s.trim())
        .filter(Boolean);
    if (pieces.length > 1 && pieces.length <= 6) {
        const parts = pieces.map((p) => translateOne(p, true));
        if (parts.every((p): p is Translation => p !== null)) {
            return {
                equations: parts.flatMap((p) => p.equations),
                summary: `Plotted ${parts.length} graphs.`,
            };
        }
    }
    return translateOne(text, false, lenient);
}

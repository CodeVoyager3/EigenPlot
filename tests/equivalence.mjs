// Decides whether two EigenPlot expressions draw the same curve, using the real engine.
import fs from 'node:fs';

const root = new URL('../', import.meta.url);
const { default: createModule } = await import(new URL('lib/wasm/eigenplot_engine.mjs', root));
const engine = await createModule({
  wasmBinary: fs.readFileSync(new URL('lib/wasm/eigenplot_engine.wasm', root)),
});
engine._engine_init();

let nextId = 1;
export function compile(expression) {
  const id = nextId++;
  const kind = engine.ccall('engine_compile_equation', 'number', ['number', 'string'], [id, expression]);
  return { id, kind, at: (x, y) => engine._engine_eval(id, x, y) };
}

const POINTS = Array.from({ length: 400 }, (_, i) => [
  Math.sin(i * 12.9898) * 6.3 + 0.0137,
  Math.sin(i * 78.233 + 1) * 6.1 + 0.0171,
]);
const close = (a, b) =>
  (!Number.isFinite(a) && !Number.isFinite(b)) || Math.abs(a - b) <= 1e-6 * (1 + Math.abs(a) + Math.abs(b));
const parts = (s) => {
  const m = /^vec\((.*)\)$/.exec(s.replace(/\s+/g, ''));
  let depth = 0;
  for (let i = 0; i < m[1].length; i++) {
    if (m[1][i] === '(') depth++;
    else if (m[1][i] === ')') depth--;
    else if (m[1][i] === ',' && !depth) return [m[1].slice(0, i), m[1].slice(i + 1)].map((p) => compile(`${p}+0*x*y`));
  }
  return [];
};

export function equivalent(a, b) {
  const f = compile(a);
  const g = compile(b);
  if (!f.kind || !g.kind) return false;
  if (f.kind === 5 && g.kind === 5) {
    const [p, q] = parts(a);
    const [r, s] = parts(b);
    return POINTS.every(([x, y]) => close(p.at(x, y), r.at(x, y)) && close(q.at(x, y), s.at(x, y)));
  }
  if (f.kind === g.kind && f.kind !== 2) return POINTS.every(([x, y]) => close(f.at(x, y), g.at(x, y)));
  // Implicit (or mixed) curves match when F and G change sign together everywhere
  const F = (c, x, y) => (c.kind === 1 ? y - c.at(x, 0) : c.at(x, y));
  if (![1, 2].includes(f.kind) || ![1, 2].includes(g.kind)) return false;
  let sign = 0;
  for (const [x, y] of POINTS) {
    const u = F(f, x, y);
    const v = F(g, x, y);
    if (!Number.isFinite(u) || !Number.isFinite(v)) {
      if (Number.isFinite(u) !== Number.isFinite(v)) return false;
      continue;
    }
    const s = Math.sign(u * v);
    if (s && sign && s !== sign) return false;
    sign ||= s;
  }
  return sign !== 0;
}

/** True when `got` satisfies one of the accepted answers. */
export function accepted(got, answers) {
  if (answers.length === 1 && answers[0] === null) return got.length === 0;
  return answers.some((answer) => {
    const want = [answer].flat();
    return got.length >= want.length && want.every((w) => got.some((g) => equivalent(g, w)));
  });
}

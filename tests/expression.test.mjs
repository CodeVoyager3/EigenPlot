// Reading typed maths, sliders and saved data. Run: npm run test:expression
import './load-ts.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compile, equivalent } from './equivalence.mjs';

const { explainInvalid, findParameters, isPlausibleExpression, needsMathjs, normalizeExpression } = await import('@/lib/expression');
const { parseChanges } = await import('@/lib/project-state');

test('handwritten notation means what people expect', () => {
  for (const [typed, meaning] of [
    ['y = sin^2(x)', 'y = sin(x)^2'], ['sin 2x', 'sin(2x)'], ['sin x cos x', 'sin(x)*cos(x)'],
    ['|x - 2| + 1', 'abs(x-2)+1'], ['y = |x| - |x - 1|', 'abs(x)-abs(x-1)'], ['x² + 3x³', 'x^2+3x^3'],
    ['√(x) · 2', '2*sqrt(x)'], ['f(x) = 2πx', '2*pi*x'], ['x**2', 'x^2'], ['3xcos(x)', '3*x*cos(x)'],
    ['cos^2 x + sin^2 x', '1+0*x'], ['e^(-x)', 'exp(-x)'], ['sec(x)', '1/cos(x)'], ['r(θ) = 2', 'r = 2'],
  ]) {
    const got = normalizeExpression(typed);
    assert.ok(compile(got).kind > 0, `${typed} → ${got} rejected`);
    assert.ok(equivalent(got, meaning), `${typed} → ${got} is not ${meaning}`);
  }
});

test('sliders appear for free letters only', () => {
  const cases = {
    'y = a*sin(b*x)': 'ab', 'x^2 + y^2 = r^2': 'r', 'r = a*cos(k*theta)': 'ak', 'y = exp(x) + ln(x)': '',
    'dy/dx = k*y': 'k', 'vec(y, -sin(x) - c*y)': 'c', 'y = mx + b': 'bm', 'y = 2pix': '', 'y = tan(x)': '',
  };
  for (const [expr, letters] of Object.entries(cases)) assert.equal(findParameters(expr).join(''), letters, expr);
});

test('errors say what to fix', () => {
  assert.match(explainInvalid('y = sin(x'), /closing bracket/);
  assert.match(explainInvalid('y = 2x +'), /unfinished/);
  assert.match(explainInvalid('y > x'), /Inequalities/);
  assert.match(explainInvalid('y = foo(x)'), /foo/);
});

test('the big fallback library loads only when it can help', () => {
  for (const s of ['y = max(x, 1)', 'asinh(x)', 'gamma(x)', 'xmax(x,2)']) assert.ok(needsMathjs(s), s);
  for (const s of ['sin(', 'y = sin(x', 'y = 2(x', 'hello', 'xsin(x) +']) assert.ok(!needsMathjs(s), s);
});

test('model output is filtered', () => {
  for (const good of ['y = 2*x', 'vec(-y, x)', 'x^2 + y^2 = 9']) assert.ok(isPlausibleExpression(good), good);
  for (const bad of ['', 'y = (x', 'plot the sine wave', 'y = x; alert(1)', 'a = b = c']) {
    assert.ok(!isPlausibleExpression(bad), bad);
  }
});

test('a save is accepted whole or rejected', () => {
  const eq = { id: 'abc', expression: 'y = x', color: '#112233', visible: true, createdAt: 1 };
  assert.ok(parseChanges({ upserts: [eq], deletes: ['x'] }));
  for (const bad of [{ id: "a'b" }, { color: 'red' }, { createdAt: NaN }, { expression: 'x'.repeat(2001) }]) {
    assert.equal(parseChanges({ upserts: [{ ...eq, ...bad }], deletes: [] }), null);
  }
  assert.equal(parseChanges({ upserts: [], deletes: [], viewport: { xMin: 1, xMax: 0, yMin: 0, yMax: 1 } }), null);
});

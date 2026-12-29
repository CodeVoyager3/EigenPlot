// Share links: a graph must survive the trip into a URL and back.
import './load-ts.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { decodeGraphState, encodeGraphState } = await import('@/lib/graph-share');
const view = { xMin: -4, xMax: 4, yMin: -3, yMax: 3 };
const equation = (expression, more = {}) => ({
  id: 'x', expression, color: '#2f5fb3', visible: true, createdAt: 1, ...more,
});

test('equations, colors, visibility, sliders and view come back', { timeout: 5000 }, async () => {
  const list = [equation('y = a*sin(x)'), equation('x² + y² = 9', { color: '#c2405f', visible: false })];
  const token = await encodeGraphState(list, view, { a: 2.5 });
  assert.match(token, /^[zr]\.[A-Za-z0-9_-]+$/);
  const back = await decodeGraphState(token);
  assert.deepEqual(
    back.equations.map(({ expression, color, visible }) => ({ expression, color, visible })),
    list.map(({ expression, color, visible }) => ({ expression, color, visible }))
  );
  assert.deepEqual(back.viewport, view);
  assert.deepEqual(back.params, { a: 2.5 });
});

test('large graphs are compressed', { timeout: 5000 }, async () => {
  const list = Array.from({ length: 40 }, (_, i) => equation(`y = sin(${i}*x) + cos(${i}*x)`));
  const token = await encodeGraphState(list, view);
  assert.ok(token.startsWith('z.') && token.length < 1500, `${token.length} characters`);
  assert.equal((await decodeGraphState(token)).equations.length, 40);
});

test('damaged links are refused, not half opened', { timeout: 5000 }, async () => {
  const good = await encodeGraphState([equation('y = x')], view);
  for (const bad of ['', 'nonsense', 'z.notreal', 'r.eyJ', good.slice(0, -8)]) {
    assert.equal(await decodeGraphState(bad), null, bad);
  }
});

test('colors from a link cannot carry anything but a color', { timeout: 5000 }, async () => {
  const token = await encodeGraphState([equation('y = x', { color: 'red;background:url(//x)' })], view);
  assert.match((await decodeGraphState(token)).equations[0].color, /^#[0-9a-f]{6}$/i);
});

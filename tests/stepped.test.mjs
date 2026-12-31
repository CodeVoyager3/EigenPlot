// The stepped shapes on the landing page. Run: npm test
import './load-ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { plotCells, steppedPath } = await import('@/lib/stepped');
const loops = (d) => (d.match(/M/g) ?? []).length;
const corners = (d) => (d.match(/Q/g) ?? []).length;

test('a single cell is one outline with four corners', () => {
  const d = steppedPath(['#']);
  assert.equal(loops(d), 1);
  assert.equal(corners(d), 4);
  assert.ok(d.endsWith('Z'));
});

test('straight runs of cells add no corners', () => {
  assert.equal(corners(steppedPath(['####'])), 4);
  assert.equal(corners(steppedPath(['#.', '##'])), 6);
});

test('holes get their own outline', () => {
  const d = steppedPath(['###', '#.#', '###']);
  assert.equal(loops(d), 2);
  assert.equal(corners(d), 8);
});

test('cells that touch only at a corner stay separate', () => {
  for (const cells of [['#.', '.#'], ['.#', '#.']]) {
    const d = steppedPath(cells);
    assert.equal(loops(d), 2, cells.join('/'));
    assert.equal(corners(d), 8, cells.join('/'));
  }
});

test('plotting a region keeps y pointing up', () => {
  assert.deepEqual(plotCells(2, 2, { x: [-1, 1], y: [-1, 1] }, (x, y) => y > 0 && x > 0), ['.#', '..']);
});

// The comparison of the language models is only as good as its expected answers.
import './load-ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAMILIAR, UNSEEN } from './models.cases.mjs';
import { equivalent } from './equivalence.mjs';

const { isPlausibleExpression } = await import('@/lib/expression');

test('every expected answer is a graph the app would accept and draw', () => {
  for (const [sentence, ...answers] of [...UNSEEN, ...FAMILIAR]) {
    for (const equation of answers.flat().filter((a) => a !== null)) {
      assert.ok(isPlausibleExpression(equation) && equivalent(equation, equation), `${sentence}: ${equation}`);
    }
  }
});

test('no sentence is listed twice', () => {
  const sentences = [...UNSEEN, ...FAMILIAR].map(([s]) => s.toLowerCase());
  assert.equal(new Set(sentences).size, sentences.length);
});

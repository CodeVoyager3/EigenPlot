// Accuracy and speed of the built-in sentence translator. Run: npm run test:language
import './load-ts.mjs';
import fs from 'node:fs';
import { CASES } from './math-language.cases.mjs';
import { HELDOUT } from './math-language.heldout.mjs';
import { accepted } from './equivalence.mjs';

const { translateLocally } = await import('@/lib/math-language');

function score(cases) {
  const misses = [];
  let wrong = 0;
  const started = performance.now();
  const results = cases.map(([prompt]) => translateLocally(prompt));
  const ms = (performance.now() - started) / cases.length;
  cases.forEach(([prompt, ...answers], i) => {
    if (accepted(results[i]?.equations ?? [], answers)) return;
    if (results[i]) wrong++;
    misses.push(`${results[i] ? 'WRONG ' : 'unsure'} ${prompt} -> ${JSON.stringify(results[i]?.equations ?? null)}`);
  });
  return { right: cases.length - misses.length, wrong, total: cases.length, ms, misses };
}

const report = (name, s) => {
  console.log(`${name}: ${s.right}/${s.total} right, ${s.wrong} wrong, ${s.total - s.right - s.wrong} left to the model, ${s.ms.toFixed(3)} ms each`);
};

const s = score(CASES);
report('sentences', s);
s.misses.forEach((m) => console.log('  ' + m));

const h = score(HELDOUT);
report('second set', h);
h.misses.forEach((m) => console.log('  ' + m));

const extra = process.argv[2]; // optional JSONL from ml/train/generate_dataset.py
if (extra) {
  const rows = fs.readFileSync(extra, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const d = score(rows.map((r) => [r.input.replace('translate to eigenplot: ', ''), JSON.parse(r.target).equations]));
  report('generated', d);
  if (process.argv.includes('-v')) d.misses.slice(0, 60).forEach((m) => console.log('  ' + m));
}
if (s.right / s.total < 0.95 || s.wrong > 2) {
  console.error('Accuracy dropped below the accepted level.');
  process.exit(1);
}

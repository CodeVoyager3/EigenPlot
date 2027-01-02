// Checks the answers in a training set: node ml/train/check_dataset.mjs ml/train/dataset.jsonl
//   1. The engine must be able to draw every answer.
//   2. Working out the numbers (eigen_text.tidy) must not change the curve.
//   3. Where the app's own translator understands a sentence, both must agree.
import '../../tests/load-ts.mjs';
import fs from 'node:fs';
import { accepted, equivalent } from '../../tests/equivalence.mjs';

const { translateLocally } = await import('@/lib/math-language');
const { isPlausibleExpression } = await import('@/lib/expression');

const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const broken = [];
const disagree = [];
let understood = 0;
for (const { kind, prompt, target, equations } of rows) {
  const copied = target === 'none' ? [] : target.split(' ; ').map((e) => e.replaceAll('**', '^'));
  const fine = equations.every((e, i) => isPlausibleExpression(e) && equivalent(e, e) && equivalent(e, copied[i]));
  if (!fine) broken.push(`${kind}: ${prompt} => ${target} => ${equations.join(' | ')}`);
  const local = translateLocally(prompt);
  if (!local) continue;
  understood++;
  if (!accepted(local.equations, [equations.length ? equations : null])) {
    disagree.push(`${kind}: ${prompt} => ${equations.join(' | ')}   translator: ${local.equations.join(' | ')}`);
  }
}
const show = Number(process.argv[3] ?? 15);
console.log(`${rows.length} sentences, ${broken.length} answers the engine cannot draw or that change when tidied`);
broken.slice(0, show).forEach((l) => console.log('  ' + l));
console.log(`The translator understands ${understood} of them and disagrees on ${disagree.length}`);
disagree.slice(0, show).forEach((l) => console.log('  ' + l));
process.exit(broken.length > rows.length * 0.005 ? 1 : 0);

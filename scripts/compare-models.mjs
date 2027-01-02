// Asks Eigen and the backup model (Groq) the same new sentences and compares their graphs.
//
//   node --env-file=.env scripts/compare-models.mjs [--save results.json]
//
// Needs EIGENPLOT_MODEL_URL (and its key) and/or GROQ_API_KEY. With only one of them, only
// that model is tested. Uses the same code as the app, so the results are what visitors get.
import '../tests/load-ts.mjs';
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { FAMILIAR, UNSEEN } from '../tests/models.cases.mjs';
import { accepted } from '../tests/equivalence.mjs';

const { askEigen, askGroq, isMathPrompt } = await import('@/lib/ai-models');
const { translateLocally } = await import('@/lib/math-language');

/** The app's limits, from ai-plot-action.ts. */
const HEAD_START_MS = 900;
const DEADLINE_MS = 6000;

const eigenUrl = process.env.EIGENPLOT_MODEL_URL?.trim().replace(/\/+$/, '');
const models = [
  eigenUrl && { name: 'Eigen', ask: askEigen, host: new URL(eigenUrl).host },
  process.env.GROQ_API_KEY && { name: 'Groq', ask: askGroq, host: 'api.groq.com' },
].filter(Boolean);
if (!models.length) {
  console.error('Set EIGENPLOT_MODEL_URL or GROQ_API_KEY first, for example with --env-file=.env');
  process.exit(1);
}

// The app treats every failed call as "no answer". Here a busy or broken server must not
// count against the model, so note what the server said.
const lastReply = new Map();
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  const { host } = new URL(url);
  lastReply.set(host, { status: 0 });
  const res = await realFetch(url, options);
  lastReply.set(host, { status: res.status, retryAfter: Number(res.headers.get('retry-after')) });
  return res;
};

async function wakeEigen() {
  const started = Date.now();
  process.stdout.write('Waking Eigen… ');
  while (Date.now() - started < 180_000) {
    const ok = await realFetch(`${eigenUrl}/health`, { signal: AbortSignal.timeout(60_000) })
      .then(async (res) => res.ok && (await res.json()).status === 'ok')
      .catch(() => false);
    if (ok) return console.log(`ready after ${((Date.now() - started) / 1000).toFixed(1)} s`);
    await sleep(3000);
  }
  throw new Error(`Eigen did not answer at ${eigenUrl}/health within 3 minutes`);
}

async function askOnce(model, sentence) {
  for (let failures = 0; ; ) {
    const started = performance.now();
    const answer = await model.ask(sentence, AbortSignal.timeout(60_000)).catch(() => null);
    const ms = Math.round(performance.now() - started);
    const { status, retryAfter } = lastReply.get(model.host) ?? { status: 0 };
    if (status === 401 || status === 403) throw new Error(`${model.name} refused the key (${status})`);
    if (status === 404) throw new Error(`${model.name}: address or model name not found (404)`);
    if (status !== 0 && status < 500 && status !== 429) return { equations: answer?.equations ?? [], ms };
    const wait = retryAfter || 5;
    if (status === 429 ? wait > 180 : ++failures === 3) {
      throw new Error(`${model.name} stopped answering (${status === 429 ? 'limit used up, try again later' : status || 'no connection'})`);
    }
    await sleep(wait * 1000 + 500);
  }
}

/** right, wrong (a graph, but not the one asked for) or none. */
const grade = (equations, answers) =>
  accepted(equations, answers) ? 'right' : equations.length ? 'wrong' : 'none';

// Only sentences that reach a model count; the built-in rules may have learned some since
const unseen = UNSEEN.filter(([s]) => !translateLocally(s) && isMathPrompt(s));
if (models[0].name === 'Eigen') await wakeEigen();
console.log(`Asking ${models.map((m) => m.name).join(' and ')} ${unseen.length + FAMILIAR.length} sentences. Groq's free limits can make this take several minutes.\n`);

const results = Object.fromEntries(models.map((m) => [m.name, []]));
const outcomes = await Promise.allSettled(
  models.map(async (model) => {
    for (const [set, cases] of [['unseen', unseen], ['familiar', FAMILIAR]]) {
      for (const [sentence, ...answers] of cases) {
        const reply = await askOnce(model, sentence);
        results[model.name].push({ set, sentence, ...reply, grade: grade(reply.equations, answers) });
      }
    }
  })
);
const problems = outcomes.filter((o) => o.status === 'rejected').map((o) => o.reason.message);

const show = { right: 'right', wrong: 'WRONG', none: 'none ' };
unseen.forEach(([sentence], i) => {
  const rows = models.map((m) => [m.name, results[m.name][i]]).filter(([, r]) => r);
  if (rows.every(([, r]) => r.grade === 'right')) return;
  console.log(sentence);
  for (const [name, r] of rows) console.log(`    ${name.padEnd(6)}${show[r.grade]}  ${r.equations.join('  |  ')}`);
});

const count = (rows, g) => rows.filter((r) => r.grade === g).length;
const line = (name, rows) =>
  `${name.padEnd(26)}${`${count(rows, 'right')}/${rows.length}`.padStart(7)}${String(count(rows, 'wrong')).padStart(14)}${String(count(rows, 'none')).padStart(12)}`;
const quantile = (values, q) => [...values].sort((a, b) => a - b)[Math.ceil(q * values.length) - 1];

const scored = Object.fromEntries(models.map((m) => [m.name, results[m.name].filter((r) => r.set === 'unseen')]));
console.log(`\n${'New sentences'.padEnd(26)}${'right'.padStart(7)}${'wrong graph'.padStart(14)}${'no answer'.padStart(12)}`);
for (const { name } of models) if (scored[name].length) console.log(line(name, scored[name]));
  else console.log(`${name.padEnd(26)}   no results`);

const { Eigen = [], Groq = [] } = scored;
const complete = Eigen.length === unseen.length && Groq.length === unseen.length;
if (complete) {
  // What a visitor gets today: the first usable answer, with Groq asked after the head start
  const usable = (r, ms = r.ms) => r.equations.length > 0 && ms <= DEADLINE_MS;
  const today = Eigen.map((e, i) => {
    const groqAt = (e.equations.length ? HEAD_START_MS : Math.min(HEAD_START_MS, e.ms)) + Groq[i].ms;
    const groqFirst = usable(Groq[i], groqAt) && groqAt < e.ms;
    return (!groqFirst && usable(e)) ? e : usable(Groq[i], groqAt) ? Groq[i] : { grade: unseen[i][1] === null ? 'right' : 'none' };
  });
  console.log(line('Both, as in the app now', today));
}

console.log('\nAnswer time                  middle   slowest 5%   over the app’s 6 s');
for (const { name } of models) {
  const times = scored[name].map((r) => r.ms);
  if (times.length) console.log(`${name.padEnd(26)}${`${quantile(times, 0.5)} ms`.padStart(9)}${`${quantile(times, 0.95)} ms`.padStart(13)}${String(times.filter((t) => t > DEADLINE_MS).length).padStart(13)}`);
}
for (const { name } of models) {
  const rows = results[name].filter((r) => r.set === 'familiar');
  if (rows.length) console.log(`\n${name}, sentences like Eigen's training: ${count(rows, 'right')}/${rows.length} right`);
}

if (complete) {
  const only = (a, b) => a.filter((r, i) => r.grade === 'right' && b[i].grade !== 'right').length;
  const e = only(Eigen, Groq);
  const g = only(Groq, Eigen);
  // Sign test: how likely is a split at least this uneven if both models were equally good?
  let p = 0;
  for (let k = 0, ways = 1; k <= Math.min(e, g); ways = (ways * (e + g - k)) / (k + 1), k++) p += ways / 2 ** (e + g);
  p = Math.min(1, 2 * p);
  console.log(`\nOnly Eigen right: ${e}. Only Groq right: ${g}. ${p < 0.05 ? `${e > g ? 'Eigen' : 'Groq'} is clearly better on these sentences.` : 'The difference is small enough to be luck.'}`);
}

const saveTo = process.argv[process.argv.indexOf('--save') + 1];
if (process.argv.includes('--save') && saveTo) fs.writeFileSync(saveTo, JSON.stringify(results, null, 2));
if (problems.length) {
  console.error(`\nIncomplete: ${problems.join('. ')}`);
  process.exit(1);
}

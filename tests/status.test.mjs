import './load-ts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const { SERVICES, addChecks, emptyHistory, formatUptime, parseHistory, recentDays } = await import('@/lib/status');

const DAY = 86_400_000;
const T = Date.UTC(2027, 0, 10, 12);

test('checks are added up per day', () => {
  let h = addChecks(emptyHistory(), { website: true, database: true }, T - DAY);
  h = addChecks(h, { website: true, database: false }, T);
  h = addChecks(h, { website: true }, T + 1000);
  const { bars, uptime } = recentDays(h, 'database', T);
  assert.equal(bars.length, 30);
  assert.deepEqual(bars.at(-1), { day: '2027-01-10', answered: 0, total: 1 });
  assert.deepEqual(bars.at(-2), { day: '2027-01-09', answered: 1, total: 1 });
  assert.equal(uptime, 0.5);
  assert.equal(recentDays(h, 'eigen', T).uptime, null, 'a service that was never checked has no uptime');
});

test('an outage is one incident, from the first failure to the next success', () => {
  let h = addChecks(emptyHistory(), { database: false }, T);
  h = addChecks(h, { database: false }, T + 600_000);
  h = addChecks(h, { website: true }, T + 900_000);
  assert.deepEqual(h.incidents, [{ service: 'database', from: T, to: null }]);
  h = addChecks(h, { database: true }, T + 1_200_000);
  assert.deepEqual(h.incidents, [{ service: 'database', from: T, to: T + 1_200_000 }]);
});

test('old days are dropped and the input is not changed', () => {
  const old = addChecks(emptyHistory(), { website: true }, T - 100 * DAY);
  const copy = structuredClone(old);
  assert.deepEqual(Object.keys(addChecks(old, { website: true }, T).days), ['2027-01-10']);
  assert.deepEqual(old, copy);
});

test('uptime never rounds up to perfect', () => {
  assert.equal(formatUptime(1), '100%');
  assert.equal(formatUptime(4319 / 4320), '99.97%');
  assert.equal(formatUptime(0.99999), '99.99%');
  assert.equal(formatUptime(0.9), '90%');
});

test('only a real history is accepted', () => {
  const h = addChecks(emptyHistory(), { website: false }, T);
  assert.deepEqual(parseHistory(JSON.parse(JSON.stringify(h))), h);
  for (const bad of [null, [], '404: Not Found', {}, { ...h, days: { x: {} } }, { ...h, days: { '2027-01-10': { website: [1] } } }, { ...h, incidents: [{ service: 'nope', from: 1, to: null }] }]) {
    assert.equal(parseHistory(bad), null);
  }
});

/** Runs the real script against a small stand-in for the site. */
async function runCheck(respond, before) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'status-'));
  const file = path.join(dir, 'history.json');
  const output = path.join(dir, 'output');
  if (before !== undefined) fs.writeFileSync(file, before);
  const asked = [];
  const server = http.createServer((req, res) => {
    asked.push(req.url);
    const services = respond(req.url, asked.length);
    res.statusCode = services ? 200 : 503;
    res.end(JSON.stringify({ services }));
  });
  await new Promise((r) => server.listen(0, r));
  const child = spawn(process.execPath, ['--no-warnings', '--experimental-strip-types', 'scripts/check-status.mjs', file], {
    env: { ...process.env, SITE_URL: `http://localhost:${server.address().port}`, RETRY_MS: '5', GITHUB_OUTPUT: output },
  });
  const code = await new Promise((r) => child.on('close', r));
  server.close();
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  const alert = fs.existsSync(output) ? fs.readFileSync(output, 'utf8').trim() : null;
  fs.rmSync(dir, { recursive: true });
  return { code, asked, text, alert, history: code === 0 ? JSON.parse(text) : null };
}
const all = (over = {}) => ({
  ...Object.fromEntries(SERVICES.map((s) => [s.id, { state: 'up' }])),
  ...Object.fromEntries(Object.entries(over).map(([id, state]) => [id, { state }])),
});
const counts = (run) => Object.values(run.history.days)[0];

test('the checker waits for Eigen to wake up, and skips what is not set up', async () => {
  const run = await runCheck((_url, n) => all({ eigen: n < 4 ? 'asleep' : 'up', groq: 'off' }));
  assert.deepEqual(counts(run), { website: [1, 1], database: [1, 1], accounts: [1, 1], eigen: [1, 1] });
  assert.equal(run.alert, 'new_problem=');
});

test('Eigen is left asleep when it was checked within the hour', async () => {
  const before = JSON.stringify(addChecks(emptyHistory(), { eigen: true }, Date.now() - 20 * 60_000));
  const run = await runCheck(() => all(), before);
  assert.deepEqual(run.asked, ['/calculator', '/api/status?eigen=skip']);
});

test('an outage is confirmed before it is recorded, and announced once', async () => {
  const hiccup = await runCheck((_url, n) => all({ database: n < 3 ? 'down' : 'up' }));
  assert.deepEqual(counts(hiccup).database, [1, 1]);
  const first = await runCheck(() => all({ database: 'down', eigen: 'asleep' }));
  assert.deepEqual(counts(first).database, [0, 1]);
  assert.deepEqual(counts(first).eigen, [0, 1]);
  assert.equal(first.alert, 'new_problem=Eigen, Saved graphs');
  const second = await runCheck(() => all({ database: 'down' }), first.text);
  assert.equal(second.alert, 'new_problem=');
});

test('when the website is down nothing is claimed about the rest', async () => {
  const run = await runCheck(() => null);
  assert.deepEqual(counts(run), { website: [0, 1] });
});

test('a damaged history stops the run and is not overwritten', async () => {
  const run = await runCheck(() => all(), '404: Not Found');
  assert.notEqual(run.code, 0);
  assert.equal(run.text, '404: Not Found');
});

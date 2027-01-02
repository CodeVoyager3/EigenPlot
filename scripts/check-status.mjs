// Checks the live site from outside and adds the result to a history file.
// Run by .github/workflows/status.yml: node scripts/check-status.mjs <history.json>
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { SERVICES, addChecks, emptyHistory, parseHistory } from '../lib/status.ts';

const site = (process.env.SITE_URL || 'https://eigenplot.vercel.app').replace(/\/+$/, '');
// The server repeats an answer for 30 s, so a second look must wait longer than that
const pause = Number(process.env.RETRY_MS || 35_000);
const file = process.argv[2];

const HOUR_MS = 3_600_000;
/** Each check wakes Eigen for 15 minutes of the host's free hours, so it gets fewer. */
const eigenIsDue = (history) => Date.now() - (history.last.eigen?.at ?? 0) > HOUR_MS - 5 * 60_000;

const get = (path) => fetch(site + path, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });

/** A single failure can be a hiccup; only three in a row count as down. */
async function websiteAnswers() {
  for (let attempt = 1; ; attempt++) {
    const ok = await get('/calculator').then((res) => res.ok, () => false);
    if (ok || attempt === 3) return ok;
    await sleep(pause);
  }
}

async function readServices(withEigen) {
  const path = withEigen ? '/api/status' : '/api/status?eigen=skip';
  let services = null;
  for (let attempt = 1; ; attempt++) {
    const answer = await get(path).then((res) => (res.ok ? res.json() : null)).catch(() => null);
    services = answer?.services ?? services;
    const states = Object.values(services ?? {}).map((s) => s.state);
    // Eigen can need more than a minute to wake up
    const attempts = states.includes('asleep') ? 6 : 3;
    if ((answer && !states.includes('down') && !states.includes('asleep')) || attempt >= attempts) return services;
    await sleep(pause);
  }
}

// A damaged file must stop the run, not be replaced by an empty one
const history = fs.existsSync(file) ? parseHistory(JSON.parse(fs.readFileSync(file, 'utf8'))) : emptyHistory();
if (!history) throw new Error(`${file} is not a status history`);

const checks = { website: await websiteAnswers() };
if (checks.website) {
  // While the website is down nothing is known about the rest, so nothing is recorded for it
  const services = await readServices(eigenIsDue(history));
  for (const { id } of SERVICES) {
    const state = services?.[id]?.state;
    if (id !== 'website' && state && state !== 'off') checks[id] = state === 'up';
  }
}

const now = Date.now();
const next = addChecks(history, checks, now);
fs.writeFileSync(file, JSON.stringify(next));
console.log(checks);

const fresh = next.incidents.filter((i) => i.from === now).map((i) => SERVICES.find((s) => s.id === i.service).name);
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `new_problem=${fresh.join(', ')}\n`);

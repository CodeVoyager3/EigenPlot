/**
 * What the status page shows and how past checks are added up. Shared by the page, the
 * API route and scripts/check-status.mjs, which plain Node runs, so: no imports here.
 */

export type ServiceId = 'website' | 'database' | 'accounts' | 'eigen' | 'groq';
/** "off" means not set up in this deployment. Eigen may be "asleep", which is not a fault. */
export type ServiceState = 'up' | 'asleep' | 'down' | 'off';

export interface Reading {
  state: ServiceState;
  /** How long the service took to answer. */
  ms?: number;
}
export type Readings = Record<ServiceId, Reading>;

export const SERVICES: { id: ServiceId; name: string; about: string; ifDown: string }[] = [
  {
    id: 'website',
    name: 'Website and calculator',
    about: 'Loads the app. Graphs are drawn on your own device.',
    ifDown: 'The app may not open. A calculator that is already open keeps drawing.',
  },
  {
    id: 'database',
    name: 'Saved graphs',
    about: 'The database behind My graphs.',
    ifDown: 'Saving is paused. Edits stay in your browser and are sent later. The calculator and share links still work.',
  },
  {
    id: 'accounts',
    name: 'Accounts',
    about: 'Signing in and out.',
    ifDown: 'Signing in may fail. The calculator works without an account.',
  },
  {
    id: 'eigen',
    name: 'Eigen',
    about: 'EigenPlot’s own small AI model. Reads sentences the built-in rules do not know.',
    ifDown: 'The backup model answers instead. Common sentences and typed equations are not affected.',
  },
  {
    id: 'groq',
    name: 'Backup AI model',
    about: 'Hosted by Groq. Steps in when Eigen is slow or asleep.',
    ifDown: 'Unusual sentences may take longer. Common sentences and typed equations are not affected.',
  },
];

export interface Incident {
  service: ServiceId;
  from: number;
  /** null while it is still going on. */
  to: number | null;
}

export interface StatusHistory {
  updatedAt: number;
  /** When each service was last checked, and what was found. */
  last: Partial<Record<ServiceId, { at: number; up: boolean }>>;
  /** Checks per UTC day as [answered, total]. */
  days: Record<string, Partial<Record<ServiceId, [number, number]>>>;
  /** Newest first. */
  incidents: Incident[];
}

const DAY_MS = 86_400_000;
const KEEP_DAYS = 90;
const KEEP_INCIDENTS = 50;
export const SHOWN_DAYS = 30;

const dayKey = (time: number) => new Date(time).toISOString().slice(0, 10);

export const emptyHistory = (): StatusHistory => ({ updatedAt: 0, last: {}, days: {}, incidents: [] });

/** Returns the history with one more round of checks. Services left out were not checked. */
export function addChecks(
  history: StatusHistory,
  checks: Partial<Record<ServiceId, boolean>>,
  now: number
): StatusHistory {
  const today = dayKey(now);
  const oldest = dayKey(now - (KEEP_DAYS - 1) * DAY_MS);
  const days = Object.fromEntries(Object.entries(history.days).filter(([day]) => day >= oldest));
  const counts = { ...days[today] };
  const last = { ...history.last };
  let incidents = history.incidents;

  for (const { id } of SERVICES) {
    const up = checks[id];
    if (up === undefined) continue;
    const [answered, total] = counts[id] ?? [0, 0];
    counts[id] = [answered + (up ? 1 : 0), total + 1];
    last[id] = { at: now, up };

    const open = incidents.find((i) => i.service === id && i.to === null);
    if (up && open) incidents = incidents.map((i) => (i === open ? { ...i, to: now } : i));
    if (!up && !open) incidents = [{ service: id, from: now, to: null }, ...incidents];
  }

  days[today] = counts;
  return { updatedAt: now, last, days, incidents: incidents.slice(0, KEEP_INCIDENTS) };
}

export interface DayBar {
  day: string;
  answered: number;
  total: number;
}

/** One entry per day, oldest first, and the share of all checks that were answered. */
export function recentDays(history: StatusHistory | null, id: ServiceId, now: number) {
  const bars: DayBar[] = Array.from({ length: SHOWN_DAYS }, (_, i) => {
    const day = dayKey(now - (SHOWN_DAYS - 1 - i) * DAY_MS);
    const [answered, total] = history?.days[day]?.[id] ?? [0, 0];
    return { day, answered, total };
  });
  const total = bars.reduce((sum, b) => sum + b.total, 0);
  const answered = bars.reduce((sum, b) => sum + b.answered, 0);
  return { bars, uptime: total ? answered / total : null };
}

/** Rounds down, so anything short of perfect never reads as 100%. */
export const formatUptime = (share: number) => `${Math.floor(share * 10_000 + 1e-6) / 100}%`;

/** Checks a downloaded history; null when it is not one. */
export function parseHistory(data: unknown): StatusHistory | null {
  const h = data as StatusHistory | null;
  const isObject = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);
  if (!h || !isObject(h) || !Number.isFinite(h.updatedAt)) return null;
  if (!isObject(h.last) || !isObject(h.days) || !Array.isArray(h.incidents)) return null;
  const isPair = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 0);
  const daysOk = Object.entries(h.days).every(
    ([day, counts]) => /^\d{4}-\d\d-\d\d$/.test(day) && isObject(counts) && Object.values(counts).every(isPair)
  );
  const incidentsOk = h.incidents.every(
    (i) => isObject(i) && SERVICES.some((s) => s.id === i.service) && Number.isFinite(i.from) && (i.to === null || Number.isFinite(i.to))
  );
  return daysOk && incidentsOk ? h : null;
}

import { db } from '@/lib/db'
import { logDatabaseError } from '@/lib/db-errors'
import { parseHistory, type Reading, type Readings, type ServiceState, type StatusHistory } from '@/lib/status'

const TIMEOUT_MS = 4000
/** However many people watch the page, each service is asked at most this often per server. */
const REUSE_MS = 30_000

/** Written by .github/workflows/status.yml. It lives outside the database so an outage can be recorded. */
const HISTORY_URL = 'https://raw.githubusercontent.com/CodeVoyager3/EigenPlot/status-data/history.json'

const get = (url: string, headers?: HeadersInit) =>
  fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })

async function checkDatabase(): Promise<ServiceState> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      // Reads a real table, so missing tables count as a fault too
      db.project.findFirst({ select: { id: true } }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Timed out')), TIMEOUT_MS)
      }),
    ])
    return 'up'
  } catch (err) {
    logDatabaseError('status', err)
    return 'down'
  } finally {
    clearTimeout(timer)
  }
}

/** Without Clerk's public keys no session can be verified, so they stand for the whole service. */
async function checkAccounts(): Promise<ServiceState> {
  const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  if (!key) return 'off'
  const host = atob(key.replace(/^pk_(?:test|live)_/, '')).replace(/\$$/, '')
  return (await get(`https://${host}/.well-known/jwks.json`)).ok ? 'up' : 'down'
}

/**
 * Eigen's free host stops it after 15 idle minutes and needs about a minute to start it
 * again, which any request triggers. Until then it does not answer, or not with JSON.
 * Whether it really wakes up is for the regular check to find out.
 */
async function checkEigen(): Promise<ServiceState> {
  const baseUrl = process.env.EIGENPLOT_MODEL_URL?.trim().replace(/\/+$/, '')
  if (!baseUrl) return 'off'
  try {
    const res = await get(`${baseUrl}/health`)
    if (res.status >= 400 && res.status < 500) return 'down'
    if (!res.ok) return 'asleep'
    return (await res.json()).status === 'ok' ? 'up' : 'down'
  } catch {
    return 'asleep'
  }
}

/** Looks the model up instead of asking it something, which would use the quota. */
async function checkGroq(): Promise<ServiceState> {
  const key = process.env.GROQ_API_KEY
  if (!key) return 'off'
  const model = process.env.GROQ_MODEL || 'openai/gpt-oss-20b'
  const res = await get(`https://api.groq.com/openai/v1/models/${model}`, { Authorization: `Bearer ${key}` })
  return res.ok ? 'up' : 'down'
}

const CHECKS = { database: checkDatabase, accounts: checkAccounts, eigen: checkEigen, groq: checkGroq }
type Checked = keyof typeof CHECKS

const recent = new Map<Checked, { at: number; reading: Promise<Reading> }>()

function read(id: Checked): Promise<Reading> {
  const known = recent.get(id)
  if (known && Date.now() - known.at < REUSE_MS) return known.reading
  const started = Date.now()
  const reading = CHECKS[id]()
    .catch((): ServiceState => 'down')
    .then((state): Reading => (state === 'up' ? { state, ms: Date.now() - started } : { state }))
  recent.set(id, { at: started, reading })
  return reading
}

/** `skipEigen` leaves the model alone, because asking would wake it up. */
export async function readServices(skipEigen: boolean): Promise<Partial<Readings>> {
  const ids = (Object.keys(CHECKS) as Checked[]).filter((id) => !(skipEigen && id === 'eigen'))
  const readings = await Promise.all(ids.map(async (id) => [id, await read(id)] as const))
  // Whoever gets this answer has reached the website
  return { website: { state: 'up' }, ...Object.fromEntries(readings) }
}

export async function loadHistory(): Promise<StatusHistory | null> {
  try {
    const res = await fetch(HISTORY_URL, { next: { revalidate: 300 }, signal: AbortSignal.timeout(TIMEOUT_MS) })
    return res.ok ? parseHistory(await res.json()) : null
  } catch {
    return null
  }
}

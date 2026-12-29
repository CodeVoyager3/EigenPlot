/** Setup faults by Prisma error code, with what to do about each. Server logs only. */
const FIXES: Record<string, string> = {
  P1000: 'The database rejected the user name or password. Check DATABASE_URL.',
  P1001: process.env.DATABASE_URL
    ? 'The database host did not answer. It may be paused, or DATABASE_URL may point to the wrong host.'
    : 'DATABASE_URL is not set in this environment.',
  P1002: 'The database host timed out. It may be paused or overloaded.',
  P1003: 'The database named in DATABASE_URL does not exist.',
  P1011:
    'The TLS certificate is not from a public authority. Use the connection string for your host’s CA, or see "Saving fails" in the README.',
  P2021: 'The tables do not exist. Run `npx prisma db push` against this database.',
  P2022: 'A column is missing. Run `npx prisma db push` against this database.',
  P2024: 'All database connections were busy. Use the pooled connection string.',
  P2037: 'The database has too many open connections. Use the pooled connection string.',
}

/**
 * Logs a database failure with its likely fix and returns a short reference that
 * is safe to show, so a report from a visitor can be matched to a cause.
 */
export function logDatabaseError(where: string, err: unknown): string {
  const raw = err && typeof err === 'object' && 'code' in err ? String(err.code) : ''
  const code = /^[A-Z0-9_]{2,20}$/.test(raw) ? raw : 'UNKNOWN'
  console.error(`[${where}] Database error ${code}. ${FIXES[code] ?? ''}`, err)
  return code
}

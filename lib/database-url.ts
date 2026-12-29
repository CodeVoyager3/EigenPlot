/** Adjusts TLS settings so a connection string can be pasted exactly as the host shows it. */
export function normalizeDatabaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return ''
  try {
    const url = new URL(rawUrl)
    const sslMode = url.searchParams.get('sslmode')

    // Supabase's strings have no sslmode, which node-postgres takes as "no encryption",
    // and its certificates come from a private authority, which strict checking rejects.
    // libpq's meaning of "require" is what works: encrypted, issuer not verified.
    if (/\.supabase\.(?:com|co)$/.test(url.hostname) && (!sslMode || sslMode === 'require')) {
      url.searchParams.set('uselibpqcompat', 'true')
      url.searchParams.set('sslmode', 'require')
      return url.toString()
    }

    if (
      url.searchParams.get('uselibpqcompat') !== 'true' &&
      (sslMode === 'prefer' || sslMode === 'require' || sslMode === 'verify-ca')
    ) {
      url.searchParams.set('sslmode', 'verify-full')
    }
    return url.toString()
  } catch {
    return rawUrl
  }
}

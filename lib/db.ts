import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '@prisma/client'

function normalizeDatabaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return ''
  try {
    const parsed = new URL(rawUrl)
    const sslMode = parsed.searchParams.get('sslmode')
    const hasLibpqCompat = parsed.searchParams.get('uselibpqcompat') === 'true'

    if (
      !hasLibpqCompat &&
      (sslMode === 'prefer' || sslMode === 'require' || sslMode === 'verify-ca')
    ) {
      parsed.searchParams.set('sslmode', 'verify-full')
    }

    return parsed.toString()
  } catch {
    return rawUrl
  }
}

const connectionString = normalizeDatabaseUrl(process.env.DATABASE_URL)

const pool = new Pool({ connectionString })
const adapter = new PrismaPg(pool)

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db = globalForPrisma.prisma ?? new PrismaClient({ adapter })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db

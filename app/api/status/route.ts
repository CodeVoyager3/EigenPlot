import { NextResponse } from 'next/server'
import { loadHistory, readServices } from '@/lib/status-checks'

/**
 * Public: how every part of EigenPlot is doing right now, and the recorded past.
 * Answers 200 even when a part is down, and never says why: reasons go to the server log.
 */
export async function GET(request: Request) {
  const skipEigen = new URL(request.url).searchParams.get('eigen') === 'skip'
  const [services, history] = await Promise.all([readServices(skipEigen), loadHistory()])
  return NextResponse.json(
    { checkedAt: Date.now(), services, history },
    { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30' } }
  )
}

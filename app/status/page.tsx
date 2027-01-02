import type { Metadata } from 'next'
import Link from 'next/link'
import { EigenMark } from '@/components/logo'
import { StatusBoard } from '@/components/status-board'
import '@/components/runcycle-hero.css'

export const metadata: Metadata = {
  title: 'Status',
  description: 'See whether EigenPlot, saved graphs, accounts and the AI models are working right now.',
}

const focus = 'rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3b588c]'

export default function StatusPage() {
  return (
    <div className="rc-page">
      <div className="mx-auto max-w-3xl px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-20 sm:px-7">
        <header className="flex min-h-12 items-center justify-between gap-4">
          <Link href="/" className={`flex min-h-10 items-center gap-2.5 text-sm font-semibold tracking-[0.12em] ${focus}`}>
            <EigenMark className="size-7" aria-hidden="true" />
            EIGENPLOT
          </Link>
          <Link
            href="/calculator"
            className={`inline-flex min-h-10 items-center text-[15px] font-medium text-[#3b588c] underline-offset-4 hover:underline ${focus}`}
          >
            Open calculator
          </Link>
        </header>
        <main className="pt-12 sm:pt-20">
          <StatusBoard />
        </main>
      </div>
    </div>
  )
}

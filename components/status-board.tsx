'use client'

import { useEffect, useState } from 'react'
import {
  SERVICES,
  SHOWN_DAYS,
  formatUptime,
  recentDays,
  type DayBar,
  type Incident,
  type Readings,
  type ServiceState,
  type StatusHistory,
} from '@/lib/status'
import { cn } from '@/lib/utils'

const REFRESH_MS = 60_000

interface Report {
  checkedAt: number
  services: Readings
  history: StatusHistory | null
}

const STATE: Record<Exclude<ServiceState, 'off'>, { label: string; text: string; dot: string }> = {
  up: { label: 'Working', text: 'text-[#16693a]', dot: 'bg-[#1f9d57]' },
  asleep: { label: 'Asleep, waking up', text: 'text-[#4b5563]', dot: 'bg-[#8b95a7]' },
  down: { label: 'Not working', text: 'text-[#b3261e]', dot: 'bg-[#d93a30]' },
}

const day = (d: string) =>
  new Date(d).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const moment = (time: number) =>
  new Date(time).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

function duration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`
}

const barColor = ({ answered, total }: DayBar) => {
  if (!total) return 'bg-[#e3e7ee]'
  if (answered === total) return 'bg-[#1f9d57]'
  return answered / total >= 0.9 ? 'bg-[#e0a021]' : 'bg-[#d93a30]'
}

const describe = (bar: DayBar) =>
  `${day(bar.day)}: ${bar.total ? `${formatUptime(bar.answered / bar.total)} of ${bar.total} checks` : 'not checked'}`

function Days({ name, history, now }: { name: string; history: ReturnType<typeof recentDays>; now: number }) {
  const [shown, setShown] = useState<number | null>(null)
  const { bars, uptime } = history
  const checked = bars.filter((b) => b.total)
  const troubled = checked.filter((b) => b.answered < b.total)
  const summary =
    uptime === null
      ? `${name} has not been checked yet.`
      : `${name}, last ${SHOWN_DAYS} days: ${formatUptime(uptime)} uptime. ` +
        (troubled.length ? `Problems on ${troubled.map(describe).join('; ')}.` : 'No problems.')

  return (
    <div className="mt-4">
      <div
        role="img"
        aria-label={summary}
        className="flex h-8 touch-pan-y gap-[3px]"
        onPointerLeave={(e) => e.pointerType === 'mouse' && setShown(null)}
      >
        {bars.map((bar, i) => (
          // The full height reacts, so thin bars are easy to hit
          <span key={bar.day} className="flex-1" onPointerEnter={() => setShown(i)} onPointerDown={() => setShown(i)}>
            <span
              className={cn(
                'block h-full rounded-[3px] transition-opacity',
                barColor(bar),
                shown !== null && shown !== i && 'opacity-45'
              )}
            />
          </span>
        ))}
      </div>
      <p className="mt-2 flex justify-between gap-3 text-[13px] text-[#5b6577] tabular-nums" aria-hidden="true">
        {shown === null ? (
          <>
            <span>{day(new Date(now - (SHOWN_DAYS - 1) * 86_400_000).toISOString())}</span>
            <span className="text-center">{uptime === null ? 'No checks yet' : `${formatUptime(uptime)} uptime`}</span>
            <span>Today</span>
          </>
        ) : (
          <span className="mx-auto font-medium text-[#0a0a0a]">{describe(bars[shown])}</span>
        )}
      </p>
    </div>
  )
}

function Problems({ incidents, now }: { incidents: Incident[]; now: number }) {
  const recent = incidents.filter((i) => (i.to ?? now) > now - SHOWN_DAYS * 86_400_000).slice(0, 10)
  return (
    <section className="mt-14" aria-labelledby="problems">
      <h2 id="problems" className="text-xl font-medium tracking-tight">
        Recent problems
      </h2>
      {recent.length === 0 ? (
        <p className="mt-3 text-[15px] text-[#4b5563]">None in the last {SHOWN_DAYS} days.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[#e5e8ef] border-y border-[#e5e8ef]">
          {recent.map((i) => (
            <li key={`${i.service}-${i.from}`} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3.5 text-[15px]">
              <span className="font-medium">{SERVICES.find((s) => s.id === i.service)?.name}</span>
              <span className="text-[#4b5563] tabular-nums">
                {moment(i.from)}, {i.to === null ? `still going on after ${duration(now - i.from)}` : `for ${duration(i.to - i.from)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function StatusBoard() {
  const [report, setReport] = useState<Report | null>(null)
  const [unreachable, setUnreachable] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let active = true
    let loading = false
    const load = async () => {
      clearTimeout(timer)
      if (loading) return
      loading = true
      try {
        const res = await fetch('/api/status', { signal: AbortSignal.timeout(20_000) })
        if (!res.ok) throw new Error(`Status ${res.status}`)
        const next: Report = await res.json()
        if (!active) return
        setReport(next)
        setUnreachable(false)
      } catch {
        if (active) setUnreachable(true)
      } finally {
        loading = false
      }
      // A hidden tab stops asking and catches up when it is looked at again
      if (active && !document.hidden) timer = setTimeout(load, REFRESH_MS)
    }
    const onVisible = () => void (document.hidden ? clearTimeout(timer) : load())
    void load()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', load)
    return () => {
      active = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', load)
    }
  }, [])

  const now = report?.checkedAt ?? 0
  const rows = SERVICES.map((service) => {
    let state: ServiceState | undefined = report?.services[service.id]?.state
    // Asleep and broken look alike at a glance. If it did not wake up for the last long check, it is broken.
    if (state === 'asleep' && report?.history?.last[service.id]?.up === false) state = 'down'
    return { ...service, state, ms: report?.services[service.id]?.ms }
  }).filter((r) => r.state !== 'off')
  const broken = rows.filter((r) => r.state === 'down')

  const [title, detail] = unreachable
    ? ['Cannot reach EigenPlot', 'Check your internet connection. If other sites open, EigenPlot is having a problem. This page keeps trying.']
    : !report
      ? ['Checking…', 'Asking every part whether it is working.']
      : broken.length === 0
        ? ['Everything is working', null]
        : [broken.length === 1 ? `${broken[0].name}: not working` : `${broken.length} parts are not working`, null]
  const tone = unreachable || broken.length ? STATE.down.dot : report ? STATE.up.dot : STATE.asleep.dot

  return (
    <>
      <div role="status">
        <h1 className="rc-heading flex items-baseline gap-[0.36em]">
          <span className={cn('size-[0.36em] shrink-0 -translate-y-[0.12em] rounded-full', tone)} aria-hidden="true" />
          {title}
        </h1>
        {detail && <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-[#4b5563]">{detail}</p>}
      </div>
      {report && !unreachable && (
        <p className="mt-4 text-[17px] text-[#4b5563] tabular-nums">
          Checked at {new Date(now).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}. Updates every
          minute.
        </p>
      )}

      <section
        aria-label="Each part"
        className={cn(
          'mt-10 divide-y divide-[#e5e8ef] overflow-hidden rounded-[20px] bg-white ring-1 ring-[#e5e8ef] ring-inset',
          unreachable && report && 'opacity-60'
        )}
      >
        {rows.map((row) => {
          const look = row.state && row.state !== 'off' ? STATE[row.state] : null
          return (
            <article key={row.id} className="p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-[17px] font-medium">{row.name}</h2>
                <p className={cn('flex items-center gap-2 text-[15px] font-medium', look?.text ?? 'text-[#5b6577]')}>
                  <span className={cn('size-2 rounded-full', look?.dot ?? 'bg-[#c9d0dc]')} aria-hidden="true" />
                  {look?.label ?? 'Checking…'}
                  {row.state === 'up' && row.ms !== undefined && (
                    <span className="font-normal text-[#5b6577] tabular-nums">
                      <span className="sr-only">Answered in </span>
                      {row.ms} ms
                    </span>
                  )}
                </p>
              </div>
              <p className="mt-1 text-[15px] leading-relaxed text-[#4b5563]">
                {row.state === 'down' ? row.ifDown : row.about}
                {row.state === 'asleep' && ' It sleeps when nobody needs it and wakes up in about a minute. Until then the backup answers.'}
              </p>
              {report ? (
                <Days name={row.name} history={recentDays(report.history, row.id, now)} now={now} />
              ) : (
                <div className="mt-4 h-[59.5px]" />
              )}
            </article>
          )
        })}
      </section>

      {report?.history && <Problems incidents={report.history.incidents} now={now} />}

      <section className="mt-14 border-t border-[#e5e8ef] pt-6 text-[15px] leading-relaxed text-[#4b5563]">
        <h2 className="font-medium text-[#0a0a0a]">How this is measured</h2>
        <p className="mt-2">
          The state beside each name is measured live. The bars come from a separate check that runs outside EigenPlot about
          every 10 minutes, and every hour for Eigen. Each bar is one day (UTC). Green means every check was answered,
          yellow at least 90%, red fewer, and grey that nothing was checked.
        </p>
      </section>
    </>
  )
}

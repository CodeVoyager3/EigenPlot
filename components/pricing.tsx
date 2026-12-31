import Link from 'next/link'
import { Check, Clock } from 'lucide-react'
import { SteppedZero } from '@/components/landing/stepped-art'
import { cn } from '@/lib/utils'

type Item = string | { planned: string }

const PLANS: { name: string; price: string; per?: string; note: string; open: boolean; items: Item[] }[] = [
  {
    name: 'Student',
    price: '$0',
    note: 'Free for personal use',
    open: true,
    items: [
      'Functions, relations, polar curves and vector fields',
      'Describe graphs in plain words',
      'Sliders, roots, peaks and crossings',
      'Automatic saving',
      'Share links and image downloads',
    ],
  },
  {
    name: 'Pro Researcher',
    price: '$12',
    per: '/ month',
    note: 'For daily research work',
    open: false,
    items: [
      'Everything in Student',
      'Unlimited AI descriptions',
      'Unlimited graphs',
      { planned: 'Photo to equation' },
      { planned: 'LaTeX export' },
    ],
  },
  {
    name: 'Lab & Team',
    price: '$39',
    per: '/ month',
    note: 'Up to 5 people',
    open: false,
    items: [
      'Everything in Pro Researcher',
      { planned: 'Shared folders' },
      { planned: 'Comments on graphs' },
      { planned: 'Single sign-on and admin controls' },
      { planned: 'API access' },
    ],
  },
]

export default function Pricing() {
  return (
    <section id="pricing" aria-labelledby="pricing-heading" className="rc-section">
      <div className="rc-container">
        <h2 id="pricing-heading" className="rc-heading">
          Free to start, <span className="rc-heading-accent">and to keep</span>
        </h2>
        <p className="rc-sub mt-4 max-w-xl">
          Everything that works today is in the free plan. Paid plans open when their extra features are ready.
        </p>
        <ul className="mt-10 grid items-stretch gap-5 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr]">
          {PLANS.map((plan) => (
            <li
              key={plan.name}
              className={cn(
                'relative isolate flex flex-col overflow-hidden rounded-[20px] p-6 sm:p-7',
                plan.open ? 'rc-sky md:max-lg:col-span-2' : 'border border-[#d5dbe6] bg-white'
              )}
            >
              {plan.open && (
                <SteppedZero className="absolute top-6 right-6 -z-10 h-32 w-auto text-[#fbfaf6] sm:h-40" />
              )}
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold">{plan.name}</h3>
                {!plan.open && (
                  <span className="rounded-full bg-[#eef1f6] px-3 py-1 text-[13px] font-medium text-[#374151]">
                    Coming soon
                  </span>
                )}
              </div>
              <p className="mt-4 flex items-baseline gap-1.5">
                <span className="text-4xl font-normal tracking-tight">{plan.price}</span>
                {plan.per && <span className="text-[15px] text-[#4b5563]">{plan.per}</span>}
              </p>
              <p className={cn('mt-1 text-[15px]', plan.open ? 'text-[#2f3b50]' : 'text-[#4b5563]')}>{plan.note}</p>
              <ul className={cn('mt-6 flex-1 space-y-3 pt-6 text-[15px]', plan.open ? 'sm:pt-14' : 'border-t border-[#d5dbe6]')}>
                {plan.items.map((item) => {
                  const planned = typeof item !== 'string'
                  const text = planned ? item.planned : item
                  return (
                    <li key={text} className="flex gap-2.5">
                      {planned ? (
                        <Clock className="mt-0.5 size-[18px] shrink-0 text-[#5b6577]" aria-hidden="true" />
                      ) : (
                        <Check className="mt-0.5 size-[18px] shrink-0 text-[#1f3a68]" aria-hidden="true" />
                      )}
                      <span className={planned ? 'text-[#4b5563]' : undefined}>
                        {text}
                        {planned && <span className="text-[13px]"> (planned)</span>}
                      </span>
                    </li>
                  )
                })}
              </ul>
              {plan.open && (
                <Link href="/signup" className="rc-action rc-action-dark mt-7 w-full">
                  Create a free account
                </Link>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

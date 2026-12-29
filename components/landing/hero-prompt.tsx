'use client'

import { useRouter } from 'next/navigation'
import Link from 'next/link'

const TRY = ['Circle with radius 3', 'Sine wave with period 4', 'Rose with 5 petals']
const href = (prompt: string) => `/calculator?q=${encodeURIComponent(prompt)}`

/** The product's main action, usable before signing up or reading anything. */
export function HeroPrompt() {
  const router = useRouter()
  return (
    <>
      {/* A plain GET form, so it works even before the page's script has loaded */}
      <form
        action="/calculator"
        className="rc-ask"
        onSubmit={(e) => {
          e.preventDefault()
          const q = String(new FormData(e.currentTarget).get('q') ?? '').trim()
          router.push(q ? href(q) : '/calculator')
        }}
      >
        <input
          name="q"
          type="text"
          maxLength={300}
          autoComplete="off"
          enterKeyHint="go"
          aria-label="Equation or description to graph"
          placeholder="parabola with vertex (2, 3)"
        />
        <button type="submit">Graph it</button>
      </form>
      <ul className="rc-try" aria-label="Examples to try">
        {TRY.map((prompt) => (
          <li key={prompt}>
            <Link href={href(prompt)}>{prompt}</Link>
          </li>
        ))}
      </ul>
    </>
  )
}

import { Staircase } from '@/components/landing/staircase'

const FEATURES = [
  {
    title: 'Plain words or real notation',
    text: 'Write “circle with radius 3 centered at (1, 2)”, or type sin^2(x), |x − 2| and 3xcos(x) the way you would on paper.',
  },
  {
    title: 'Exact points, not guesses',
    text: 'Roots, peaks and crossings are marked for you, including where a line meets a circle. Click one to pin its coordinates.',
  },
  {
    title: 'Sliders for any letter',
    text: 'Use a letter such as a or k in an equation and a slider appears. Drag it to see what the number really does.',
  },
  {
    title: 'Sharp at every zoom',
    text: 'Curves are recalculated as you move, not stretched, so they stay crisp from the whole picture down to a single point.',
  },
  {
    title: 'Saved without a save button',
    text: 'Graphs in your account save as you type. Lose your connection and the last changes are kept until you are back.',
  },
  {
    title: 'Made for every screen and hand',
    text: 'On a phone, the graph and equations share the screen with a math keypad. On a keyboard, every control and point can be reached.',
  },
]

export default function Features() {
  return (
    <section id="features" aria-labelledby="features-heading" className="rc-section">
      <div className="rc-container">
        <h2 id="features-heading" className="rc-heading max-w-2xl">
          Less typing, <span className="rc-heading-accent">more seeing</span>
        </h2>
        <Staircase>
          <dl className="rc-stairs mt-10 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="border-t-2 border-[#3b588c] pt-4">
                <dt className="text-lg font-semibold tracking-tight">{f.title}</dt>
                <dd className="mt-2 text-base leading-relaxed text-[#4b5563]">{f.text}</dd>
              </div>
            ))}
          </dl>
        </Staircase>
      </div>
    </section>
  )
}

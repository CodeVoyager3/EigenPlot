import { Staircase } from '@/components/landing/staircase'
import { BlossomArt, HeartArt, SteppedA, SteppedHeart, SteppedIcon } from '@/components/landing/stepped-art'

const MORE = [
  {
    icon: 'crossing',
    title: 'Exact points, not guesses',
    text: 'Roots, peaks and crossings are marked for you, including where a line meets a circle. Click one to pin its coordinates.',
  },
  {
    icon: 'check',
    title: 'Saved without a save button',
    text: 'Graphs in your account save as you type. Lose your connection and the last changes are kept until you are back.',
  },
  {
    icon: 'screens',
    title: 'Made for every screen and hand',
    text: 'On a phone, the graph and equations share the screen with a math keypad. On a keyboard, every control and point can be reached.',
  },
] as const

export default function Features() {
  return (
    <section id="features" aria-labelledby="features-heading" className="rc-section">
      <div className="rc-container">
        <h2 id="features-heading" className="rc-heading max-w-2xl">
          Less typing, <span className="rc-heading-accent">more seeing</span>
        </h2>
        <Staircase>
          <ul className="rc-stairs mt-10 grid gap-5 md:grid-cols-3">
            <li className="rc-poster rc-poster-paper">
              <h3 className="rc-poster-title">
                Say it plainly. <span className="block text-[#6b7485]">See it drawn.</span>
              </h3>
              <BlossomArt className="rc-poster-bleed" />
              <p className="rc-poster-text">
                Write “rose with 5 petals”, or type sin^2(x), |x − 2| and 3xcos(x) the way you would on paper.
              </p>
            </li>
            <li className="rc-poster rc-poster-sky">
              <SteppedHeart className="absolute -top-12 -right-16 -z-10 w-48 text-white/20" />
              <h3 className="rc-poster-title">
                One letter. <span className="block text-[#33466b]">Endless curves.</span>
              </h3>
              <SteppedA className="rc-poster-art w-[74%] text-[#fbfaf6]" />
              <p className="rc-poster-text">
                Use a letter such as a or k in an equation and a slider appears. Drag it to see what the number really does.
              </p>
            </li>
            <li className="rc-poster rc-poster-leaf">
              <h3 className="rc-poster-title">
                <span className="block text-[#a9b8b0]">Zoom right in.</span> It stays sharp.
              </h3>
              <HeartArt className="rc-poster-art w-[88%]" />
              <p className="rc-poster-text">
                Curves are recalculated as you move, not stretched, so they stay crisp from the whole picture down to a single point.
              </p>
            </li>
          </ul>
        </Staircase>
        <dl className="mt-14 grid gap-x-10 gap-y-10 md:grid-cols-3">
          {MORE.map((f) => (
            <div key={f.title}>
              <SteppedIcon name={f.icon} className="h-9 w-auto text-[#3b588c]" />
              <dt className="mt-4 text-lg font-semibold tracking-tight">{f.title}</dt>
              <dd className="mt-2 text-base leading-relaxed text-[#4b5563]">{f.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

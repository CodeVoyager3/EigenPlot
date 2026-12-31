import { useId, type ReactNode } from 'react'
import { plotCells, steppedPath, type Cells } from '@/lib/stepped'
import { cn } from '@/lib/utils'

/* Decorative shapes for the landing page. Each is hidden from screen readers:
   the text beside it says the same thing. */

const n = (v: number) => Number(v.toFixed(3))
const inHeart = (x: number, y: number) => (x * x + y * y - 1) ** 3 <= x * x * y ** 3

/** (x² + y² − 1)³ = x²y³, once on a coarse grid and once exactly. */
const HEART = { cols: 13, rows: 12, x: [-1.3, 1.3] as [number, number], y: [-1.12, 1.28] as [number, number] }
const HEART_CELLS = plotCells(HEART.cols, HEART.rows, HEART, inHeart)
const HEART_CURVE = Array.from({ length: 180 }, (_, i) => {
  const angle = (i / 180) * 2 * Math.PI
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)]
  let [low, high] = [0, 2]
  for (let k = 0; k < 24; k++) {
    const r = (low + high) / 2
    if (inHeart(r * dx, r * dy)) low = r
    else high = r
  }
  return `${n(((low * dx - HEART.x[0]) / 2.6) * HEART.cols)} ${n(((HEART.y[1] - low * dy) / 2.4) * HEART.rows)}`
}).join('L')

const LETTER_A = ['.#####..', '.....##.', '.....##.', '.######.', '##...##.', '##...##.', '.######.', '......##']
const ZERO = ['.#####.', '##...##', '##...##', '##...##', '##...##', '##...##', '##...##', '.#####.']

const ICONS = {
  /** Two lines crossing */
  crossing: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  check: ['......##', '.....###', '##..###.', '######..', '.####...', '..##....'],
  /** A phone in front of a wide screen */
  screens: ['######.', '#....#.', '#..####', '####..#', '...#..#', '...####'],
}

function Gradient({ id, flip }: { id: string; flip?: boolean }) {
  return (
    <linearGradient id={id} x1="0.2" y1={flip ? 1 : 0} x2="0.75" y2={flip ? 0 : 1}>
      <stop offset="0" stopColor="#7f9fd6" />
      <stop offset="0.5" stopColor="#b4c9ea" />
      <stop offset="1" stopColor="#f6cdaa" />
    </linearGradient>
  )
}

function Shape({
  cells,
  radius,
  className,
  children,
}: {
  cells: Cells
  radius?: number
  className?: string
  children?: ReactNode
}) {
  return (
    <svg viewBox={`0 0 ${cells[0].length} ${cells.length}`} className={className} fill="currentColor" aria-hidden="true">
      <path d={steppedPath(cells, radius)} fillRule="evenodd" />
      {children}
    </svg>
  )
}

export const SteppedA = ({ className }: { className?: string }) => (
  <Shape cells={LETTER_A} radius={0.42} className={className} />
)

export const SteppedZero = ({ className }: { className?: string }) => (
  <Shape cells={ZERO} radius={0.48} className={className} />
)

export const SteppedIcon = ({ name, className }: { name: keyof typeof ICONS; className?: string }) => (
  <Shape cells={ICONS[name]} radius={0.3} className={className} />
)

/** The coarse heart as a plain silhouette. */
export const SteppedHeart = ({ className }: { className?: string }) => (
  <Shape cells={HEART_CELLS} radius={0.45} className={className} />
)

/** The coarse heart with the true curve drawn over it. */
export function HeartArt({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox={`-0.3 -0.3 ${HEART.cols + 0.6} ${HEART.rows + 0.6}`} className={className} aria-hidden="true">
      <defs>
        <Gradient id={id} />
      </defs>
      <path d={steppedPath(HEART_CELLS, 0.45)} fill={`url(#${id})`} />
      <path d={`M${HEART_CURVE}Z`} fill="none" stroke="#ffffff" strokeWidth="0.13" strokeLinejoin="round" />
    </svg>
  )
}

/** Full-width window with a step up and a step down. The spare columns run past the card's edges. */
const WINDOW = [
  '....######......',
  '....########....',
  ...Array<string>(8).fill('################'),
  '....########....',
  '......######....',
]
/** Blossom image: 2880 × 1800, shown so that 640 of its pixels span the window's 14 columns. */
const SCALE = 14 / 640
const PHOTO = { x: 30, y: 452 }
/** Centre of the blossom that faces us, and the direction of its first petal. */
const FLOWER = { x: 346, y: 708.5, radius: 99, turn: 35.5 }
const ROSE = Array.from({ length: 241 }, (_, i) => {
  const angle = (i / 240) * Math.PI
  const r = FLOWER.radius * Math.cos(5 * angle)
  const at = angle + (FLOWER.turn * Math.PI) / 180
  return `${n((FLOWER.x + r * Math.cos(at) - PHOTO.x) * SCALE)} ${n((FLOWER.y - r * Math.sin(at) - PHOTO.y) * SCALE)}`
}).join('L')

/** A five-petal blossom from the hero, traced by the curve r = cos(5θ). */
export function BlossomArt({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 14 12" className={className} aria-hidden="true">
      <defs>
        <clipPath id={id}>
          <path d={steppedPath(WINDOW, 0.45)} transform="translate(-1 0)" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <image
          href="/hero/blossoms.jpg"
          x={-PHOTO.x * SCALE}
          y={-PHOTO.y * SCALE}
          width={2880 * SCALE}
          height={1800 * SCALE}
          preserveAspectRatio="none"
        />
        <path d={`M${ROSE}`} fill="none" stroke="#ffffff" strokeWidth="0.09" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** The page ends in a stepped sine wave instead of a straight line. */
const EDGE_COLS = 112
const EDGE_ROWS = 4
const EDGE = steppedPath(
  plotCells(EDGE_COLS, EDGE_ROWS + 1, { x: [0, EDGE_COLS], y: [-EDGE_ROWS, 1] }, (x, y) => {
    return y > -2 + 1.7 * Math.sin((2 * Math.PI * x) / 28)
  }),
  0.45
)

export const SteppedEdge = ({ className }: { className?: string }) => (
  <svg
    viewBox={`0 1 ${EDGE_COLS} ${EDGE_ROWS}`}
    preserveAspectRatio="xMidYMin slice"
    className={cn('pointer-events-none', className)}
    fill="currentColor"
    aria-hidden="true"
  >
    <path d={EDGE} />
  </svg>
)

/** Left edge of the graph, stepping into the panel beside it. */
const SIDE = steppedPath(
  Array.from({ length: 48 }, (_, r) => ['...#', '...#', '..##', '.###', '.###', '..##'][Math.floor(r / 2) % 6]),
  0.45
)

export const SteppedSide = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 3 48" preserveAspectRatio="xMaxYMin slice" className={cn('pointer-events-none', className)} fill="currentColor" aria-hidden="true">
    <path d={SIDE} />
  </svg>
)

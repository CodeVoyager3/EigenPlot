/** Rows of a pixel drawing, `#` for a filled cell. */
export type Cells = readonly string[]

/** Plots a region on a coarse grid. `inside` gets graph coordinates, with y pointing up. */
export function plotCells(
  cols: number,
  rows: number,
  view: { x: [number, number]; y: [number, number] },
  inside: (x: number, y: number) => boolean
): string[] {
  const at = ([from, to]: [number, number], i: number, n: number) => from + ((to - from) * (i + 0.5)) / n
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) =>
      inside(at(view.x, c, cols), at(view.y, rows - 1 - r, rows)) ? '#' : '.'
    ).join('')
  )
}

type Point = [number, number]

/** Corner points of every outline: clockwise around filled areas, counter-clockwise around holes. */
function outlines(cells: Cells): Point[][] {
  const filled = (c: number, r: number) => cells[r]?.[c] === '#'
  const from = new Map<string, Point[]>()
  const edge = (a: Point, b: Point) => {
    const key = a.join()
    from.set(key, [...(from.get(key) ?? []), b])
  }
  cells.forEach((row, r) => {
    for (let c = 0; c < row.length; c++) {
      if (!filled(c, r)) continue
      if (!filled(c, r - 1)) edge([c, r], [c + 1, r])
      if (!filled(c + 1, r)) edge([c + 1, r], [c + 1, r + 1])
      if (!filled(c, r + 1)) edge([c + 1, r + 1], [c, r + 1])
      if (!filled(c - 1, r)) edge([c, r + 1], [c, r])
    }
  })

  const loops: Point[][] = []
  for (const [key, ends] of from) {
    while (ends.length > 0) {
      const start = key.split(',').map(Number) as Point
      const loop: Point[] = []
      let prev = start
      let here = ends.pop()!
      while (true) {
        const [dx, dy] = [here[0] - prev[0], here[1] - prev[1]]
        const options = from.get(here.join()) ?? []
        // Where two cells only touch at a corner, turn right so they stay separate
        const right = options.findIndex(([x, y]) => x - here[0] === -dy && y - here[1] === dx)
        const closed = here[0] === start[0] && here[1] === start[1]
        const next = closed && right < 0 ? undefined : options.splice(Math.max(right, 0), 1)[0]
        if (!next) {
          loop.push(here)
          break
        }
        if (next[0] - here[0] !== dx || next[1] - here[1] !== dy) loop.push(here)
        prev = here
        here = next
      }
      loops.push(loop)
    }
  }
  return loops
}

/** SVG path for a pixel drawing, one unit per cell, with every inner and outer corner rounded. */
export function steppedPath(cells: Cells, radius = 0.4): string {
  const n = (v: number) => String(Number(v.toFixed(3)))
  return outlines(cells)
    .map((loop) => {
      const parts = loop.map((corner, i) => {
        const toward = (other: Point) => {
          const length = Math.hypot(other[0] - corner[0], other[1] - corner[1])
          const t = Math.min(radius, length / 2) / length
          return `${n(corner[0] + (other[0] - corner[0]) * t)} ${n(corner[1] + (other[1] - corner[1]) * t)}`
        }
        const before = toward(loop[(i + loop.length - 1) % loop.length])
        const after = toward(loop[(i + 1) % loop.length])
        return `${i === 0 ? 'M' : 'L'}${before}Q${n(corner[0])} ${n(corner[1])} ${after}`
      })
      return `${parts.join('')}Z`
    })
    .join('')
}

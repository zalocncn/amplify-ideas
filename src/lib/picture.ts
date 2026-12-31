import { clamp, simplify, type Art, type Mark } from './art'
import { press } from './stamps'

/** Tools for laying out a picture across a quilt of 3 by 3 squares and cutting it up. */
export type Line = { c: number; w: number; at: (t: number) => [number, number]; n?: number }

const COLS = 3, ROWS = 3
/** Each square is off by a little, the way hands that cannot see each other would miss by a finger's width. */
const NUDGE = [[0, 0], [6, -9], [-8, 5], [10, 8], [0, 0], [-6, 11], [7, -6], [-9, 4], [5, 9]] as const

export const through = (...pts: [number, number][]) => (t: number): [number, number] => {
  // Catmull-Rom through the points, so a few numbers make a smooth line.
  const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)))
  const u = t * (pts.length - 1) - k
  const g = (i: number) => pts[clamp(i, 0, pts.length - 1)]!
  const [p0, p1, p2, p3] = [g(k - 1), g(k), g(k + 1), g(k + 2)]
  const f = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u)
  return [f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]
}

/** A stamp, an open line and a filled shape on one square. */
export const s = press
export const l = (c: number, w: number, ...p: number[]): Mark => ({ c, w, f: 0, p })
export const shape = (c: number, ...p: number[]): Mark => ({ c, w: 6, f: 1, p })

/** Cuts a line that runs over the whole quilt into its squares. */
function slice(line: Line): { idx: number; mark: Mark }[] {
  const n = line.n ?? 220
  const out: { idx: number; mark: Mark }[] = []
  let idx = -1
  let run: number[] = []
  let prev: [number, number] | null = null
  const local = (i: number, x: number, y: number) => {
    const [nx, ny] = NUDGE[i]!
    return [clamp(Math.round(x - (i % COLS) * 1000 + (y % 1000 > 60 ? nx : 0))), clamp(Math.round(y - Math.floor(i / COLS) * 1000 + ny))]
  }
  const end = () => { if (run.length >= 4) out.push({ idx, mark: { c: line.c, w: line.w, f: 0, p: simplify(run, 3) } }); run = [] }
  for (let i = 0; i <= n; i++) {
    const [x, y] = line.at(i / n)
    const cell = clamp(Math.floor(y / 1000), 0, ROWS - 1) * COLS + clamp(Math.floor(x / 1000), 0, COLS - 1)
    if (cell !== idx) {
      if (run.length) { run.push(...local(idx, x, y)); end() }
      idx = cell
      if (prev) run.push(...local(cell, ...prev))
    }
    run.push(...local(cell, x, y))
    prev = [x, y]
  }
  end()
  return out
}

/** Nine drawings: the lines that run across the quilt, cut up, with what belongs to each square on top. */
export function cutUp(lines: Line[], cloths: Art['cloth'][], own: Mark[][]): Art[] {
  const cut = lines.flatMap(slice)
  return own.map((marks, idx) => ({ v: 1, cloth: cloths[idx]!, marks: [...cut.filter(c => c.idx === idx).map(c => c.mark), ...marks] }))
}

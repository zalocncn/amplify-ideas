import { SIZE, type Art, type Cloth, type Mark } from './art'

export type Side = 'n' | 'e' | 's' | 'w'
/** A strip cut from a finished neighbour. `side` is where it lies on the square being drawn. */
export type Seam = { side: Side; cloth: Cloth; marks: Mark[] }

/** How much of a neighbour shows: 120 of 1000 units. */
export const DEPTH = 120
/** A line counts as touching the edge from this close. */
const TOUCH = 8
/** Two ends meet across a seam when they are this close along it. */
const MEET = 45

const opposite: Record<Side, Side> = { n: 's', s: 'n', e: 'w', w: 'e' }

/** How far inside the strip a point lies; below zero is outside. */
function inside(edge: Side, x: number, y: number): number {
  if (edge === 'n') return DEPTH - y
  if (edge === 's') return y - (SIZE - DEPTH)
  if (edge === 'w') return DEPTH - x
  return x - (SIZE - DEPTH)
}

/**
 * Keeps the part of each mark within DEPTH of one edge. The database does the
 * same in private.cut_edge; tests/backend compares the two, so change both.
 */
export function cutEdge(marks: Mark[], edge: Side): Mark[] {
  const out: Mark[] = []
  for (const m of marks) {
    const n = m.p.length / 2
    const closed = m.f === 1
    let run: number[] = []
    const last = closed ? n : n - 1
    for (let i = 0; i < last; i++) {
      const j = (i + 1) % n
      const ax = m.p[i * 2]!, ay = m.p[i * 2 + 1]!, bx = m.p[j * 2]!, by = m.p[j * 2 + 1]!
      const da = inside(edge, ax, ay), db = inside(edge, bx, by)
      if (da >= 0 && (closed || run.length === 0)) run.push(ax, ay)
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db)
        run.push(Math.floor(ax + (bx - ax) * t + 0.5), Math.floor(ay + (by - ay) * t + 0.5))
      }
      if (!closed) {
        if (db >= 0) run.push(bx, by)
        else if (run.length) {
          if (run.length >= 4) out.push({ c: m.c, w: m.w, f: 0, p: run })
          run = []
        }
      }
    }
    if (run.length >= (closed ? 6 : 4)) out.push({ c: m.c, w: m.w, f: m.f, p: run })
  }
  return out
}

/** The squares that share an edge with `idx`. */
export function neighbours(idx: number, cols: number, rows: number): { side: Side; idx: number }[] {
  const col = idx % cols
  const row = Math.floor(idx / cols)
  const out: { side: Side; idx: number }[] = []
  if (row > 0) out.push({ side: 'n', idx: idx - cols })
  if (col < cols - 1) out.push({ side: 'e', idx: idx + 1 })
  if (row < rows - 1) out.push({ side: 's', idx: idx + cols })
  if (col > 0) out.push({ side: 'w', idx: idx - 1 })
  return out
}

/** The strips to show around `idx`, given the finished drawings. */
export function seamsFor(idx: number, cols: number, rows: number, finished: (idx: number) => Art | null): Seam[] {
  return neighbours(idx, cols, rows).flatMap(n => {
    const art = finished(n.idx)
    return art ? [{ side: n.side, cloth: art.cloth, marks: cutEdge(art.marks, opposite[n.side]) }] : []
  })
}

/** Where marks meet an edge, as positions along it, with near-duplicates merged. */
function touches(marks: Mark[], edge: Side): { at: number; c: number }[] {
  const found: { at: number; c: number }[] = []
  const upright = edge === 'e' || edge === 'w'
  for (const m of marks) {
    for (let i = 0; i < m.p.length; i += 2) {
      const x = m.p[i]!, y = m.p[i + 1]!
      if (DEPTH - inside(edge, x, y) <= TOUCH) found.push({ at: upright ? y : x, c: m.c })
    }
  }
  found.sort((a, b) => a.at - b.at)
  const merged: { at: number; c: number }[] = []
  for (const t of found) {
    const prev = merged[merged.length - 1]
    if (prev && t.at - prev.at < MEET) continue
    merged.push(t)
  }
  return merged
}

export type Thread = { side: Side; at: number; c: number; caught: boolean }

/** The neighbours' lines that reach this square, and whether a line here picks each one up. */
export function threads(seams: Seam[], marks: Mark[]): Thread[] {
  return seams.flatMap(s => {
    const mine = touches(marks, s.side)
    return touches(s.marks, opposite[s.side]).map(t => ({
      side: s.side, at: t.at, c: t.c, caught: mine.some(m => Math.abs(m.at - t.at) <= MEET),
    }))
  })
}

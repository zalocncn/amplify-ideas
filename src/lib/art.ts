/** A drawing is a list of marks on a 1000 x 1000 square of cloth. */
export type Mark = {
  /** Colour: an index into CLOTHS. */
  c: number
  /** Width of the line, 1 to 90. */
  w: number
  /** 1 for a filled, closed shape; 0 for a line. */
  f: 0 | 1
  /** x0, y0, x1, y1, ... whole numbers from 0 to 1000. */
  p: number[]
}
export type Cloth = { c: number; p: number }
export type Art = { v: 1; cloth: Cloth; marks: Mark[] }

export const SIZE = 1000
export const MAX_MARKS = 400
/** 200 points. Longer lines are split; the database holds to the same number. */
export const MAX_NUMBERS_PER_MARK = 400
export const MAX_NUMBERS = 24000

export const CLOTHS = [
  { name: 'Indigo', hex: '#25306b' },
  { name: 'Sky', hex: '#8dbbe3' },
  { name: 'Marigold', hex: '#f5b52e' },
  { name: 'Tomato', hex: '#de4a2f' },
  { name: 'Rose', hex: '#f1a3b8' },
  { name: 'Leaf', hex: '#2f7a53' },
  { name: 'Mint', hex: '#b9e0cd' },
  { name: 'Linen', hex: '#f8f4e6' },
  { name: 'Plum', hex: '#6b2f63' },
  { name: 'Soot', hex: '#22242c' },
  { name: 'Bark', hex: '#8a5a3b' },
  { name: 'Silver', hex: '#c3c9d6' },
] as const

export const PATTERNS = ['Plain', 'Dots', 'Stripes', 'Gingham', 'Sprigs', 'Crosses'] as const

export const WIDTHS = [
  { name: 'Fine', w: 10 },
  { name: 'Medium', w: 24 },
  { name: 'Bold', w: 52 },
] as const

export const blankArt = (): Art => ({ v: 1, cloth: { c: 7, p: 0 }, marks: [] })

const int = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

const only = (v: object, ...keys: string[]) => Object.keys(v).every(k => keys.includes(k))

const isPoints = (p: unknown, most: number): p is number[] =>
  Array.isArray(p) && p.length >= 4 && p.length <= most && p.length % 2 === 0 && p.every(n => int(n, 0, SIZE))

type Limits = { marks: number; perMark: number; numbers: number }
const DRAWING: Limits = { marks: MAX_MARKS, perMark: MAX_NUMBERS_PER_MARK, numbers: MAX_NUMBERS }
/** Cutting a strip can turn one zigzag line into many, so a strip may hold more marks than a drawing. */
export const STRIP: Limits = { marks: MAX_NUMBERS / 2, perMark: MAX_NUMBERS_PER_MARK * 2, numbers: MAX_NUMBERS * 2 }

export function readMarks(v: unknown, limits = DRAWING): Mark[] | null {
  if (!Array.isArray(v) || v.length > limits.marks) return null
  const out: Mark[] = []
  let total = 0
  for (const m of v) {
    if (typeof m !== 'object' || m === null || !only(m, 'c', 'w', 'f', 'p')) return null
    const { c, w, f, p } = m as Record<string, unknown>
    if (!int(c, 0, CLOTHS.length - 1) || !int(w, 1, 90) || !int(f, 0, 1) || !isPoints(p, limits.perMark)) return null
    total += p.length
    out.push({ c, w, f: f as 0 | 1, p })
  }
  return total <= limits.numbers ? out : null
}

export function readCloth(v: unknown): Cloth | null {
  if (typeof v !== 'object' || v === null || !only(v, 'c', 'p')) return null
  const { c, p } = v as Record<string, unknown>
  return int(c, 0, CLOTHS.length - 1) && int(p, 0, PATTERNS.length - 1) ? { c, p } : null
}

/** Reads a drawing that came from outside this code. Anything unexpected is refused whole. */
export function readArt(v: unknown): Art | null {
  if (typeof v !== 'object' || v === null || (v as { v?: unknown }).v !== 1 || !only(v, 'v', 'cloth', 'marks')) return null
  const cloth = readCloth((v as { cloth?: unknown }).cloth)
  const marks = readMarks((v as { marks?: unknown }).marks)
  return cloth && marks ? { v: 1, cloth, marks } : null
}

export const clamp = (n: number, lo = 0, hi = SIZE) => Math.min(hi, Math.max(lo, n))

/** Drops points that sit within `slack` of the line between their neighbours (Ramer, Douglas, Peucker). */
export function simplify(p: number[], slack = 2.5): number[] {
  const n = p.length / 2
  if (n < 3) return p
  const keep = new Uint8Array(n)
  keep[0] = keep[n - 1] = 1
  const stack: [number, number][] = [[0, n - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const ax = p[a * 2]!, ay = p[a * 2 + 1]!, dx = p[b * 2]! - ax, dy = p[b * 2 + 1]! - ay
    const len = dx * dx + dy * dy
    let far = 0
    let at = -1
    for (let i = a + 1; i < b; i++) {
      const px = p[i * 2]! - ax, py = p[i * 2 + 1]! - ay
      const t = len ? clamp((px * dx + py * dy) / len, 0, 1) : 0
      const d = Math.hypot(px - t * dx, py - t * dy)
      if (d > far) { far = d; at = i }
    }
    if (far > slack) { keep[at] = 1; stack.push([a, at], [at, b]) }
  }
  const out: number[] = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2]!, p[i * 2 + 1]!)
  return out
}

/** Splits a line that is too long for one mark into marks that share their end points. */
export function inPieces(p: number[]): number[][] {
  const out: number[][] = []
  for (let i = 0; i < p.length - 2; i += MAX_NUMBERS_PER_MARK - 2) out.push(p.slice(i, i + MAX_NUMBERS_PER_MARK))
  return out
}

/** SVG path for a mark: lines are rounded through their midpoints, shapes keep their corners soft too. */
export function pathOf(m: Mark): string {
  const p = m.p
  const n = p.length / 2
  if (m.f) {
    let d = ''
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const mx = (p[i * 2]! + p[j * 2]!) / 2, my = (p[i * 2 + 1]! + p[j * 2 + 1]!) / 2
      d += i === 0 ? `M${mx} ${my}` : `Q${p[i * 2]} ${p[i * 2 + 1]} ${mx} ${my}`
    }
    const mx = (p[0]! + p[2]!) / 2, my = (p[1]! + p[3]!) / 2
    return `${d}Q${p[0]} ${p[1]} ${mx} ${my}Z`
  }
  let d = `M${p[0]} ${p[1]}`
  if (n === 2) return `${d}L${p[2]} ${p[3]}`
  for (let i = 1; i < n - 1; i++) {
    const end = i === n - 2
    const x = end ? p[i * 2 + 2]! : (p[i * 2]! + p[i * 2 + 2]!) / 2
    const y = end ? p[i * 2 + 3]! : (p[i * 2 + 1]! + p[i * 2 + 3]!) / 2
    d += `Q${p[i * 2]} ${p[i * 2 + 1]} ${x} ${y}`
  }
  return d
}

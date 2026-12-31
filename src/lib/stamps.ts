import { clamp, type Mark } from './art'

type Shape = { f: 0 | 1; c?: number; pts: [number, number][] }

const TAU = Math.PI * 2
/** Points of a curve around the origin, in a box from -1 to 1. */
const around = (n: number, at: (t: number) => [number, number]): [number, number][] =>
  Array.from({ length: n }, (_, i) => at((i / n) * TAU))
const ring = (r: number, cx = 0, cy = 0, n = 20) => around(n, t => [cx + Math.cos(t) * r, cy + Math.sin(t) * r])

/** `c` set on a shape keeps that colour; the rest take the colour in hand. */
export const STAMPS: { name: string; shapes: Shape[] }[] = [
  { name: 'Heart', shapes: [{ f: 1, pts: around(32, t => [Math.sin(t) ** 3 * 0.95, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]) }] },
  { name: 'Star', shapes: [{ f: 1, pts: Array.from({ length: 40 }, (_, i) => {
    const k = i / 4, a = Math.floor(k), u = k - a
    const v = (j: number): [number, number] => { const r = j % 2 ? 0.44 : 1; const t = (j / 10) * TAU - TAU / 4; return [Math.cos(t) * r, Math.sin(t) * r] }
    const [x0, y0] = v(a), [x1, y1] = v(a + 1)
    return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u] as [number, number]
  }) }] },
  { name: 'Flower', shapes: [
    { f: 1, pts: around(60, t => { const r = 0.66 + 0.32 * Math.cos(6 * t); return [Math.cos(t) * r, Math.sin(t) * r] }) },
    { f: 1, c: 2, pts: ring(0.26) },
  ] },
  { name: 'Leaf', shapes: [
    { f: 1, pts: [...Array.from({ length: 12 }, (_, i) => { const u = i / 12; return [Math.sin(u * Math.PI) * 0.46, -1 + 2 * u] as [number, number] }), ...Array.from({ length: 12 }, (_, i) => { const u = 1 - i / 12; return [-Math.sin(u * Math.PI) * 0.46, -1 + 2 * u] as [number, number] })] },
    { f: 0, c: 7, pts: [[0, -0.7], [0, 0.1], [0, 0.95]] },
  ] },
  { name: 'Circle', shapes: [{ f: 1, pts: ring(0.9, 0, 0, 28) }] },
  { name: 'Moon', shapes: [{ f: 1, pts: [...Array.from({ length: 18 }, (_, i) => { const t = TAU * (0.2 + (i / 17) * 0.6); return [Math.cos(t) * 0.95 + 0.2, Math.sin(t) * 0.95] as [number, number] }), ...Array.from({ length: 12 }, (_, i) => { const t = TAU * (0.755 - (i / 11) * 0.51); return [Math.cos(t) * 0.78 + 0.52, Math.sin(t) * 0.78] as [number, number] })] }] },
  { name: 'House', shapes: [
    { f: 1, pts: [[-0.7, 1], [-0.7, 0.5], [-0.7, 0], [-0.7, -0.1], [0, -0.1], [0.7, -0.1], [0.7, 0], [0.7, 0.5], [0.7, 1], [0.6, 1], [0, 1], [-0.6, 1]] },
    { f: 1, c: 3, pts: [[-0.98, -0.05], [-0.9, -0.12], [-0.5, -0.5], [-0.05, -0.92], [0.05, -0.92], [0.5, -0.5], [0.9, -0.12], [0.98, -0.05], [0.5, -0.05], [-0.5, -0.05]] },
    { f: 1, c: 2, pts: [[-0.2, 1], [-0.2, 0.7], [-0.2, 0.36], [-0.1, 0.32], [0.1, 0.32], [0.2, 0.36], [0.2, 0.7], [0.2, 1], [0, 1]] },
  ] },
  { name: 'Bird', shapes: [
    { f: 1, pts: [[-0.98, -0.2], [-0.72, -0.4], [-0.5, -0.5], [-0.24, -0.38], [0, -0.1], [0.4, -0.12], [0.98, -0.42], [0.8, 0], [0.42, 0.42], [0, 0.55], [-0.4, 0.4], [-0.62, 0.05], [-0.7, -0.12]] },
    { f: 1, c: 9, pts: ring(0.07, -0.5, -0.24, 8) },
  ] },
]

/** Presses a stamp onto the cloth. `size` is half its width; `turn` is in quarter-eighths of a circle. */
export function press(stamp: number, x: number, y: number, size: number, turn: number, c: number): Mark[] {
  const a = (turn / 16) * TAU
  const cos = Math.cos(a), sin = Math.sin(a)
  return STAMPS[stamp]!.shapes.map(s => ({
    c: s.c === undefined ? c : s.c === c ? 7 : s.c,
    w: clamp(Math.round(size * 0.08), 4, 30),
    f: s.f,
    p: s.pts.flatMap(([px, py]) => [
      clamp(Math.round(x + (px * cos - py * sin) * size)),
      clamp(Math.round(y + (px * sin + py * cos) * size)),
    ]),
  }))
}

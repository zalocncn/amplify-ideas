import { describe, expect, it } from 'vitest'
import type { Mark } from '../../src/lib/art'
import { cutEdge, neighbours, seamsFor, threads } from '../../src/lib/seams'

const line = (...p: number[]): Mark => ({ c: 1, w: 10, f: 0, p })
const shape = (...p: number[]): Mark => ({ c: 1, w: 10, f: 1, p })

describe('cutEdge', () => {
  it('cuts a line where it enters the strip', () => {
    expect(cutEdge([line(0, 500, 1000, 500)], 'e')).toEqual([line(880, 500, 1000, 500)])
    expect(cutEdge([line(0, 500, 1000, 500)], 'w')).toEqual([line(0, 500, 120, 500)])
  })
  it('shows nothing of a line that stays away from the edge', () => {
    expect(cutEdge([line(300, 300, 700, 700)], 'n')).toEqual([])
  })
  it('splits a line that leaves the strip and comes back', () => {
    expect(cutEdge([line(100, 0, 100, 400, 500, 400, 500, 0)], 'n')).toEqual([line(100, 0, 100, 120), line(500, 120, 500, 0)])
  })
  it('keeps a shape closed along the cut', () => {
    expect(cutEdge([shape(400, 900, 600, 900, 600, 700, 400, 700)], 's')).toEqual([shape(400, 900, 600, 900, 600, 880, 400, 880)])
  })
  it('never lets out a point from beyond the strip', () => {
    const scribble = line(...Array.from({ length: 200 }, (_, i) => Math.floor(Math.abs(Math.sin(i * 12.9)) * 1000)))
    for (const [edge, inside] of [['n', (_: number, y: number) => y <= 120], ['s', (_: number, y: number) => y >= 880], ['w', (x: number) => x <= 120], ['e', (x: number) => x >= 880]] as const)
      for (const m of cutEdge([scribble, { ...scribble, f: 1 }], edge))
        for (let i = 0; i < m.p.length; i += 2) expect(inside(m.p[i]!, m.p[i + 1]!)).toBe(true)
  })
})

it('neighbours stop at the border of the quilt', () => {
  expect(neighbours(0, 3, 2)).toEqual([{ side: 'e', idx: 1 }, { side: 's', idx: 3 }])
  expect(neighbours(4, 3, 2)).toEqual([{ side: 'n', idx: 1 }, { side: 'e', idx: 5 }, { side: 'w', idx: 3 }])
})

describe('threads', () => {
  const left = { v: 1 as const, cloth: { c: 7, p: 0 }, marks: [line(500, 300, 1000, 300)] }
  const seams = seamsFor(1, 2, 2, i => (i === 0 ? left : null))
  it('finds the line that crosses the seam', () => {
    expect(threads(seams, [])).toEqual([{ side: 'w', at: 300, c: 1, caught: false }])
  })
  it('counts it as caught when a line starts close by', () => {
    expect(threads(seams, [line(0, 330, 400, 600)])[0]!.caught).toBe(true)
    expect(threads(seams, [line(0, 420, 400, 600)])[0]!.caught).toBe(false)
    expect(threads(seams, [line(200, 300, 400, 600)])[0]!.caught).toBe(false)
  })
})

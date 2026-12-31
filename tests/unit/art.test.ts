import { describe, expect, it } from 'vitest'
import { blankArt, pathOf, readArt, simplify } from '../../src/lib/art'
import { STAMPS, press } from '../../src/lib/stamps'

describe('readArt', () => {
  const good = { v: 1, cloth: { c: 3, p: 1 }, marks: [{ c: 0, w: 10, f: 0, p: [0, 0, 1000, 1000] }] }
  it('accepts a drawing and drops fields it does not know', () => {
    expect(readArt({ ...good, extra: '<script>' })).toEqual(good)
  })
  it.each([
    ['nothing', null],
    ['another version', { ...good, v: 2 }],
    ['a colour that does not exist', { ...good, cloth: { c: 12, p: 0 } }],
    ['a point off the cloth', { ...good, marks: [{ c: 0, w: 10, f: 0, p: [0, 0, 1001, 0] }] }],
    ['half a point', { ...good, marks: [{ c: 0, w: 10, f: 0, p: [0, 0, 5] }] }],
    ['text where a number goes', { ...good, marks: [{ c: 0, w: 10, f: 0, p: [0, 0, '5', 5] }] }],
    ['a fraction', { ...good, marks: [{ c: 0, w: 10, f: 0, p: [0, 0, 5.5, 5] }] }],
    ['too many marks', { ...good, marks: Array(401).fill(good.marks[0]) }],
    ['too many points', { ...good, marks: Array(13).fill({ c: 0, w: 1, f: 0, p: Array(2000).fill(1) }) }],
  ])('refuses %s', (_, v) => expect(readArt(v)).toBeNull())
})

describe('simplify', () => {
  it('keeps corners and drops points on a straight run', () => {
    expect(simplify([0, 0, 50, 0, 100, 0, 100, 50, 100, 100])).toEqual([0, 0, 100, 0, 100, 100])
  })
  it('leaves a dot alone', () => expect(simplify([5, 5, 5, 6])).toEqual([5, 5, 5, 6]))
})

describe('stamps', () => {
  it('always fit the cloth and pass the reader, wherever they are pressed', () => {
    for (let s = 0; s < STAMPS.length; s++)
      for (const [x, y] of [[0, 0], [1000, 1000], [500, 500], [990, 20]] as const)
        for (const turn of [0, 5]) expect(readArt({ ...blankArt(), marks: press(s, x, y, 200, turn, 2) })).not.toBeNull()
  })
  it('keep their middle visible when the colour in hand matches it', () => {
    const [petals, middle] = press(2, 500, 500, 100, 0, 2)
    expect(middle!.c).not.toBe(petals!.c)
  })
})

it('pathOf writes only numbers and path letters', () => {
  for (const f of [0, 1] as const) expect(pathOf({ c: 0, w: 4, f, p: [0, 0, 10, 0, 10, 10, 0, 10] })).toMatch(/^[MLQZ0-9 .]+$/)
})

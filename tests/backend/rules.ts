import { describe, expect, it } from 'vitest'
import type { Art } from '../../src/lib/art'
import { makeDemo, freeUp } from '../../demo/make'
import { seamsFor, threads } from '../../src/lib/seams'
import type { Backend, Problem } from '../../src/data/types'

/** Gives each caller a session of their own. */
export type Open = (tag: string) => Promise<Backend>

export const across: Art = { v: 1, cloth: { c: 1, p: 2 }, marks: [{ c: 3, w: 24, f: 0, p: [0, 500, 500, 480, 1000, 500] }, { c: 5, w: 10, f: 1, p: [400, 400, 600, 400, 600, 600] }] }

const refused = (p: Promise<unknown>, problem: Problem) => expect(p).rejects.toMatchObject({ problem })

/** The rules of the game, checked the same way against the stand-in and the real backend. */
export function rules(open: Open) {
  const start = async () => {
    const [ana, ben, eve] = await Promise.all([open('ana'), open('ben'), open('eve')])
    const id = await ana.createQuilt({ title: 'For Rosa', recipient: 'Rosa', message: 'Good luck!', cols: 2, rows: 2, name: 'Ana' })
    const { inviteCode } = await ana.quilt(id)
    await ben.join(inviteCode, 'Ben')
    return { ana, ben, eve, id, inviteCode }
  }
  const draw = async (who: Backend, id: string, idx: number, art = across) => {
    await who.claim(id, idx)
    await who.saveDrawing(id, idx, art)
    await who.finish(id, idx)
  }

  describe('before the unfolding', () => {
    it('hands a drawing to its maker and to nobody else, the organizer included', async () => {
      const { ana, ben, eve, id } = await start()
      await draw(ben, id, 0)
      expect((await ben.drawings(id)).map(d => d.idx)).toEqual([0])
      expect(await ana.drawings(id)).toEqual([])
      expect(await eve.drawings(id)).toEqual([])
      await refused(ana.drawing(id, 0), 'not_your_square')
      expect(await ana.peek(id)).toEqual({ request: `GET /rest/drawings?select=idx,art&quilt_id=eq.${id}`, status: 200, rows: [] })
      expect((await ben.peek(id)).rows).toEqual([{ idx: 0, art: across }])
    })
    it('gives a neighbour the strip along the shared edge, and only once they hold the square', async () => {
      const { ana, ben, id } = await start()
      await draw(ben, id, 0)
      expect(await ana.seams(id, 1)).toEqual([])
      await ana.claim(id, 1)
      expect(await ana.seams(id, 1)).toEqual(seamsFor(1, 2, 2, i => (i === 0 ? across : null)))
      expect(await ben.seams(id, 1)).toEqual([])
    })
    it('shows no seam of a square that is not finished', async () => {
      const { ana, ben, id } = await start()
      await ben.claim(id, 0)
      await ben.saveDrawing(id, 0, across)
      await ana.claim(id, 1)
      expect(await ana.seams(id, 1)).toEqual([])
    })
    it('keeps the quilt from people who were not invited', async () => {
      const { ana, eve, id } = await start()
      await refused(eve.quilt(id), 'not_found')
      await refused(eve.claim(id, 0), 'not_a_member')
      await refused(eve.unfold(id, true), 'not_yours_to_unfold')
      await refused(eve.deleteQuilt(id), 'not_yours_to_change')
      expect((await eve.quilts()).some(q => q.id === id)).toBe(false)
      expect((await ana.quilts()).some(q => q.id === id)).toBe(true)
    })
  })

  describe('squares', () => {
    it('go to one person when two reach for the same one', async () => {
      const { ana, ben, id } = await start()
      const results = await Promise.allSettled([ana.claim(id, 2), ben.claim(id, 2)])
      expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
      expect((await ana.quilt(id)).squares[2]!.state).toBe('claimed')
    })
    it('are held one at a time', async () => {
      const { ben, id } = await start()
      await ben.claim(id, 0)
      await refused(ben.claim(id, 1), 'finish_first')
    })
    it('cannot be drawn on by anyone but their maker, or after they are finished', async () => {
      const { ana, ben, id } = await start()
      await ben.claim(id, 0)
      await refused(ana.saveDrawing(id, 0, across), 'not_your_square')
      await refused(ana.finish(id, 0), 'not_your_square')
      await refused(ben.finish(id, 0), 'empty_square')
      await ben.saveDrawing(id, 0, across)
      await ben.finish(id, 0)
      await refused(ben.saveDrawing(id, 0, across), 'not_your_square')
    })
    it('refuse a drawing that is not one', async () => {
      const { ben, id } = await start()
      await ben.claim(id, 0)
      await expect(ben.saveDrawing(id, 0, { v: 1, cloth: { c: 99, p: 0 }, marks: [] })).rejects.toThrow()
      await expect(ben.saveDrawing(id, 0, { ...across, marks: [{ c: 0, w: 5, f: 0, p: [0, 0, 5000, 0] }] })).rejects.toThrow()
    })
    it('refuse a drawing with anything extra in it, or a line of more than 200 points', async () => {
      const { ben, id } = await start()
      await ben.claim(id, 0)
      const mark = across.marks[0]!
      const extra: object[] = [
        { ...across, note: 'x' }, { ...across, cloth: { ...across.cloth, note: 'x' } }, { ...across, marks: [{ ...mark, note: 'x' }] },
        { ...across, marks: [{ ...mark, p: Array(402).fill(5) }] },
      ]
      for (const art of extra) await expect(ben.saveDrawing(id, 0, art as Art), JSON.stringify(art).slice(0, 80)).rejects.toThrow()
      expect(await ben.drawing(id, 0)).toEqual({ v: 1, cloth: { c: 7, p: 0 }, marks: [] })
      await ben.saveDrawing(id, 0, { ...across, marks: [{ ...mark, p: Array(400).fill(5) }] })
    })
    it('stay as they were cut when a save races the finish', async () => {
      const { ana, ben, id } = await start()
      await ana.claim(id, 1)
      await ben.claim(id, 0)
      const other: Art = { ...across, marks: [{ c: 0, w: 52, f: 0, p: [500, 500, 1000, 900] }] }
      for (let round = 0; round < 40; round++) {
        await ben.saveDrawing(id, 0, across)
        await Promise.allSettled([ben.finish(id, 0), ben.saveDrawing(id, 0, other), ben.saveDrawing(id, 0, other)])
        expect((await ben.quilt(id)).squares[0]!.state).toBe('done')
        const kept = await ben.drawing(id, 0)
        expect(await ana.seams(id, 1), `round ${round}`).toEqual(seamsFor(1, 2, 2, i => (i === 0 ? kept : null)))
        await ben.reopen(id, 0)
      }
    })
    it('cannot be swept for their edges: two given back, and there is no third', async () => {
      const { ana, ben, eve, id, inviteCode } = await start()
      // Before anything is finished there is no edge to see, so changing your mind is free.
      for (let i = 0; i < 3; i++) { await ben.claim(id, 1); await ben.release(id, 1) }
      await draw(ana, id, 0)
      // Being freed by the organizer does not count against anybody.
      await ben.claim(id, 1); await ana.release(id, 1)
      await ben.claim(id, 1); await ben.release(id, 1)
      await ben.claim(id, 2); await ben.release(id, 2)
      await refused(ben.claim(id, 1), 'gave_back_twice')
      // Leaving and coming back does not start the count again.
      await ben.eraseMyWork()
      await ben.join(inviteCode, 'Ben')
      await refused(ben.claim(id, 1), 'gave_back_twice')
      await eve.join(inviteCode, 'Eve')
      await eve.claim(id, 1)
    })
    it('can be taken back by their maker, which pulls their seams', async () => {
      const { ana, ben, id } = await start()
      await draw(ben, id, 0)
      await ana.claim(id, 1)
      await refused(ana.reopen(id, 0), 'finish_first')
      await ben.reopen(id, 0)
      expect(await ana.seams(id, 1)).toEqual([])
      expect(await ben.drawing(id, 0)).toEqual(across)
    })
    it('can be freed by the organizer, never by another member', async () => {
      const { ana, ben, id } = await start()
      await ana.claim(id, 3)
      await refused(ben.release(id, 3), 'not_your_square')
      await ana.release(id, 3)
      await draw(ben, id, 0)
      await ana.release(id, 0)
      expect((await ana.quilt(id)).squares[0]).toMatchObject({ state: 'free', maker: null })
      expect(await ben.drawings(id)).toEqual([])
    })
  })

  describe('the unfolding', () => {
    it('is the organizer\'s to do, and says when squares are missing', async () => {
      const { ana, ben, id } = await start()
      await refused(ana.unfold(id, true), 'nothing_to_unfold')
      await draw(ben, id, 0)
      await refused(ben.unfold(id, true), 'not_yours_to_unfold')
      await refused(ana.unfold(id, false), 'not_finished')
    })
    it('opens the finished squares to the members and to whoever has the link', async () => {
      const { ana, ben, eve, id, inviteCode } = await start()
      await draw(ben, id, 0)
      await ana.claim(id, 1)
      await ana.saveDrawing(id, 1, across)
      await ana.unfold(id, true)
      expect((await ana.drawings(id)).map(d => d.idx).sort()).toEqual([0, 1])
      expect((await ben.drawings(id)).map(d => d.idx)).toEqual([0])
      expect(await eve.drawings(id)).toEqual([])
      const { viewToken } = await ben.quilt(id)
      const seen = await eve.view(viewToken!)
      expect(seen).toEqual({ title: 'For Rosa', recipient: 'Rosa', message: 'Good luck!', cols: 2, rows: 2, squares: [{ idx: 0, maker: 'Ben', art: across }] })
      await refused(ben.claim(id, 2), 'already_unfolded')
      await refused(eve.join(inviteCode, 'Eve'), 'already_unfolded')
      await refused(eve.view('0'.repeat(32)), 'not_found')
    })
    it('lets the organizer take a square off, for members and for the link', async () => {
      const { ana, ben, eve, id } = await start()
      await draw(ben, id, 0)
      await draw(ana, id, 1)
      await ana.unfold(id, true)
      await refused(ben.hide(id, 1, true), 'not_yours_to_change')
      await ana.hide(id, 0, true)
      expect((await ana.drawings(id)).map(d => d.idx)).toEqual([1])
      expect((await eve.view((await ana.quilt(id)).viewToken!)).squares.map(s => s.idx)).toEqual([1])
    })
  })

  it('the demo has free squares beside finished ones, and a finished quilt behind a link', async () => {
    const people: Backend[] = []
    const demo = await makeDemo(async name => { const b = await open(name.toLowerCase().replace(/\W/g, '')); people.push(b); return b })
    const visitor = await open('visitor')
    await visitor.join(demo.inviteCode, 'Visitor')
    expect((await visitor.quilt(demo.quilt)).squares.map(s => s.state)).toEqual(['done', 'free', 'done', 'free', 'done', 'free', 'done', 'free', 'done'])
    expect(await visitor.drawings(demo.quilt)).toEqual([])
    await visitor.claim(demo.quilt, 1)
    const seams = await visitor.seams(demo.quilt, 1)
    expect(seams.map(s => s.side).sort()).toEqual(['e', 's', 'w'])
    expect(threads(seams, []).length).toBeGreaterThanOrEqual(2)
    expect((await visitor.view(demo.viewToken)).squares).toHaveLength(9)
    expect(await freeUp(people[0]!, demo.quilt)).toBe(0)
    expect(await freeUp(people[0]!, demo.quilt, 4)).toBe(1)
    expect((await visitor.quilt(demo.quilt)).squares.filter(s => s.state === 'free')).toHaveLength(4)
  })

  it('an invitation shows what it is for, and no names of makers', async () => {
    const { ben, eve, id, inviteCode } = await start()
    await draw(ben, id, 0)
    expect(await eve.invite(inviteCode)).toEqual({ title: 'For Rosa', recipient: 'Rosa', organizer: 'Ana', cols: 2, rows: 2, free: 3, status: 'open' })
    await refused(eve.invite('nope'), 'no_such_invite')
  })

  it('erasing your work empties your squares and removes your quilts', async () => {
    const { ana, ben, id } = await start()
    await draw(ben, id, 0)
    const own = await ben.createQuilt({ title: 'Mine', recipient: 'Me', message: '', cols: 2, rows: 2, name: 'Ben' })
    await ben.eraseMyWork()
    expect(await ben.quilts()).toEqual([])
    await refused(ben.quilt(own), 'not_found')
    const q = await ana.quilt(id)
    expect(q.squares[0]).toMatchObject({ state: 'free', maker: null })
    expect(q.members).toEqual(['Ana'])
  })
}

import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { beforeAll, describe, expect, it } from 'vitest'
import { amplifyBackend } from '../../src/data/amplify'
import type { Mark } from '../../src/lib/art'
import { cutEdge, type Side } from '../../src/lib/seams'
import { across, rules } from './rules'

// Runs against the local stack only: start it with `aws amplifygen3 local run`.
const { local } = JSON.parse(readFileSync('amplify.local.json', 'utf8')) as { local: { endpoint: string } }
const KEY = 'hpk_v1.local'
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(local.endpoint)) throw new Error('These tests write rows. They run against the local stack only.')

const person = async (tag: string) => {
  const b = amplifyBackend(local.endpoint, KEY)
  await b.signUp(tag, `${tag}-${randomUUID()}@example.com`, randomUUID())
  return b
}

beforeAll(async () => {
  const r = await fetch(`${local.endpoint}/health`)
  if (!r.ok) throw new Error('The local stack is not running.')
})

rules(person)

describe('the data API, called directly', () => {
  const raw = async (tag: string) => {
    const c = createClient<any>(local.endpoint, KEY)
    const email = `${tag}-${randomUUID()}@example.com`
    const password = randomUUID()
    await c.auth.signUp.email({ name: tag, email, password })
    await c.auth.signIn.email({ email, password })
    return c
  }
  it('gives a signed-out caller no table at all', async () => {
    const c = createClient<any>(local.endpoint, KEY)
    for (const t of ['quilts', 'members', 'squares', 'drawings', 'seams']) {
      const r = await c.from(t).select('*')
      expect(r.error?.code, t).toBe('42501')
    }
    expect((await c.rpc('create_quilt', { p_title: 'x', p_recipient: 'x', p_message: '', p_cols: 2, p_rows: 2, p_name: 'x' })).error).not.toBeNull()
  })
  it('refuses writes that go around the functions', async () => {
    const c = await raw('mallory')
    const { data: id } = await c.rpc('create_quilt', { p_title: 'x', p_recipient: 'x', p_message: '', p_cols: 2, p_rows: 2, p_name: 'M' })
    expect((await c.from('squares').update({ state: 'done' }).eq('quilt_id', id).select()).error?.code).toBe('42501')
    expect((await c.from('quilts').update({ status: 'unfolded' }).eq('id', id).select()).error?.code).toBe('42501')
    expect((await c.from('members').insert({ quilt_id: id, user_id: 'someone', name: 'x' })).error?.code).toBe('42501')
    expect((await c.from('drawings').insert({ quilt_id: id, idx: 0, maker_id: 'someone', art: across })).error?.code).toBe('42501')
    await c.rpc('claim_square', { p_quilt: id, p_idx: 0 })
    expect((await c.from('drawings').update({ maker_id: 'someone' }).eq('quilt_id', id).select()).error?.code).toBe('42501')
    expect((await c.from('seams').delete().eq('quilt_id', id).select()).error?.code).toBe('42501')
  })
  it('does not serve the private helpers', async () => {
    const c = await raw('mallory')
    expect((await c.rpc('my_quilts')).error).not.toBeNull()
    expect((await c.rpc('cut_edge', { marks: [], edge: 'n' })).error).not.toBeNull()
  })
  it('turns away sizes and names outside the limits', async () => {
    const c = await raw('mallory')
    const make = (o: object) => c.rpc('create_quilt', { p_title: 'x', p_recipient: 'x', p_message: '', p_cols: 2, p_rows: 2, p_name: 'M', ...o })
    for (const o of [{ p_cols: 1 }, { p_rows: 5 }, { p_title: '   ' }, { p_title: 'x'.repeat(61) }, { p_name: '' }, { p_message: 'x'.repeat(281) }])
      expect((await make(o)).error, JSON.stringify(o)).not.toBeNull()
  })
})

it('the database cuts seams exactly as the browser does', async () => {
  let seed = 7
  const rnd = (n: number) => { seed = (seed * 48271) % 2147483647; return seed % n }
  const [ana, ben] = [await person('ana'), await person('ben')]
  for (let round = 0; round < 6; round++) {
    const marks: Mark[] = Array.from({ length: 12 }, () => ({
      c: rnd(12), w: 1 + rnd(90), f: rnd(2) as 0 | 1, p: Array.from({ length: 2 * (2 + rnd(30)) }, () => rnd(1001)),
    }))
    const id = await ana.createQuilt({ title: 'x', recipient: 'x', message: '', cols: 3, rows: 3, name: 'Ana' })
    await ben.join((await ana.quilt(id)).inviteCode, 'Ben')
    await ana.claim(id, 4)
    await ana.saveDrawing(id, 4, { v: 1, cloth: { c: 0, p: 0 }, marks })
    await ana.finish(id, 4)
    for (const [idx, side, edge] of [[1, 's', 'n'], [7, 'n', 's'], [3, 'e', 'w'], [5, 'w', 'e']] as [number, Side, Side][]) {
      await ben.claim(id, idx)
      expect(await ben.seams(id, idx)).toEqual([{ side, cloth: { c: 0, p: 0 }, marks: cutEdge(marks, edge) }])
      await ben.saveDrawing(id, idx, across)
      await ben.finish(id, idx)
    }
  }
})

it('the largest drawing the database accepts is finished well inside its eight second limit', async () => {
  const ana = await person('ana')
  const id = await ana.createQuilt({ title: 'x', recipient: 'x', message: '', cols: 3, rows: 3, name: 'Ana' })
  await ana.claim(id, 4)
  // 60 lines of 200 points, each stepping in and out of the strips at every edge.
  const zigzag = Array.from({ length: 200 }, (_, i) => [[60, 60], [500, 500], [940, 940], [500, 500]][i % 4]!).flat()
  await ana.saveDrawing(id, 4, { v: 1, cloth: { c: 0, p: 0 }, marks: Array.from({ length: 60 }, () => ({ c: 0, w: 5, f: 0 as const, p: zigzag })) })
  const from = performance.now()
  await ana.finish(id, 4)
  expect(performance.now() - from).toBeLessThan(2000)
})

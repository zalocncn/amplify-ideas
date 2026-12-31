import type { Backend, Square } from '../src/data/types'
import { Refused } from '../src/data/types'
import type { Art } from '../src/lib/art'
import { garden, seaSerpent } from './pictures'

export { amplifyBackend } from '../src/data/amplify'

// Made-up people. Each one draws through the same calls the screens use.
const MAKERS = ['Nell', 'Omar', 'Pip', 'Great-aunt Sal', 'Juno']
const TAKEN = [0, 2, 4, 6, 8]
const HOUR = 3_600_000

export type Join = (name: string) => Promise<Backend>
export type Demo = { open: { id: string; inviteCode: string }[]; finished: string; viewToken: string }

/** `slow_down` means the sign-in service wants a pause, so wait and ask again. */
export async function patiently<T>(work: () => Promise<T>, pause = 11_000): Promise<T> {
  for (let tries = 0; ; tries++) {
    try { return await work() } catch (e) {
      if (!(e instanceof Refused && e.problem === 'slow_down') || tries === 9) throw e
      await new Promise(done => setTimeout(done, pause))
    }
  }
}

const everybody = async (join: Join) => {
  const people: Backend[] = []
  for (const name of MAKERS) people.push(await join(name))
  return people
}

/** Starts a quilt with everybody on it and lets them draw the squares in `which`. */
async function sew(people: Backend[], picture: typeof garden, which: number[], title = picture.title) {
  const owner = people[0]!
  const id = await owner.createQuilt({ title, recipient: picture.recipient, message: picture.message, cols: 3, rows: 3, name: MAKERS[0]! })
  const { inviteCode } = await owner.quilt(id)
  for (let i = 1; i < people.length; i++) await people[i]!.join(inviteCode, MAKERS[i]!)
  for (const [i, idx] of which.entries()) {
    const who = people[i % people.length]!
    await who.claim(id, idx)
    await who.saveDrawing(id, idx, picture.squares[idx] as Art)
    await who.finish(id, idx)
  }
  return { id, inviteCode }
}

const ALL = garden.squares.map((_, idx) => idx)

/**
 * For somebody who looks at the app alone: `copies` quilts with five squares
 * finished and a free square beside each, and one unfolded quilt with its link.
 * Several copies make it less likely that no square is free. One visitor can
 * still fill them all, and then they stay full until `freeUp` runs again.
 */
export async function makeDemo(join: Join, copies = 3): Promise<Demo> {
  const people = await everybody(join)
  const open: Demo['open'] = []
  for (let n = 1; n <= copies; n++) open.push(await sew(people, seaSerpent, TAKEN, `Demo ${n}: a sea serpent. Use any made-up name`))
  const { id } = await sew(people, garden, ALL)
  await people[0]!.unfold(id, false)
  return { open, finished: id, viewToken: (await people[0]!.quilt(id)).viewToken! }
}

/** For filming: a quilt with free squares, and a whole one that is still folded. The last person to join is the visitor. */
export async function makeFilm(join: Join): Promise<{ open: string; inviteCode: string; folded: string }> {
  const people = await everybody(join)
  const { id, inviteCode } = await sew(people, seaSerpent, TAKEN)
  const folded = await sew(people, garden, ALL)
  await join('Ben')
  return { open: id, inviteCode, folded: folded.id }
}

/**
 * Makes room on a demo quilt until `atLeast` squares are free. Finished squares
 * go first, the oldest before the newer ones. A square somebody is still drawing
 * is left alone unless it was taken more than six hours ago.
 */
export async function freeUp(owner: Backend, id: string, { atLeast = 3, now = Date.now() } = {}): Promise<number> {
  const age = (s: Square) => now - Date.parse(s.claimedAt ?? '')
  for (let freed = 0; ; freed++) {
    // Read again before each one: a visitor may have taken a finished square back to change it.
    const { squares } = await owner.quilt(id)
    if (squares.filter(s => s.state === 'free').length >= atLeast) return freed
    const visitors = squares.filter(s => !TAKEN.includes(s.idx)).sort((a, b) => age(b) - age(a))
    const next = visitors.find(s => s.state === 'done') ?? visitors.find(s => s.state === 'claimed' && age(s) > 6 * HOUR)
    if (!next) return freed
    await owner.release(id, next.idx)
  }
}

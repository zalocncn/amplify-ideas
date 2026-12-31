import type { Backend } from '../src/data/types'
import { Refused } from '../src/data/types'
import type { Art } from '../src/lib/art'
import { garden, seaSerpent } from './pictures'

export { amplifyBackend } from '../src/data/amplify'

// Made-up people. Each one draws through the same calls the screens use.
const MAKERS = ['Nell', 'Omar', 'Pip', 'Great-aunt Sal', 'Juno']
const TAKEN = [0, 2, 4, 6, 8]

export type Demo = { quilt: string; inviteCode: string; finishedQuilt: string; viewToken: string }

/** `slow_down` means the sign-in service wants a pause, so wait and ask again. */
export async function patiently<T>(work: () => Promise<T>, pause = 11_000): Promise<T> {
  for (let tries = 0; ; tries++) {
    try { return await work() } catch (e) {
      if (!(e instanceof Refused && e.problem === 'slow_down') || tries === 9) throw e
      await new Promise(done => setTimeout(done, pause))
    }
  }
}

const draw = async (who: Backend, id: string, idx: number, art: Art) => {
  await who.claim(id, idx)
  await who.saveDrawing(id, idx, art)
  await who.finish(id, idx)
}

/**
 * Two quilts for somebody who looks at the app alone: one with five squares
 * finished and a free square beside each, and one unfolded, with its link.
 * `join` signs a new made-up person up.
 */
export async function makeDemo(join: (name: string) => Promise<Backend>): Promise<Demo> {
  const people: Backend[] = []
  for (const name of MAKERS) people.push(await join(name))
  const owner = people[0]!
  const start = async (picture: typeof garden) => {
    const id = await owner.createQuilt({ title: picture.title, recipient: picture.recipient, message: picture.message, cols: 3, rows: 3, name: MAKERS[0]! })
    const { inviteCode } = await owner.quilt(id)
    for (let i = 1; i < people.length; i++) await people[i]!.join(inviteCode, MAKERS[i]!)
    return { id, inviteCode }
  }
  const open = await start(seaSerpent)
  for (const [i, idx] of TAKEN.entries()) await draw(people[i]!, open.id, idx, seaSerpent.squares[idx]!)
  const done = await start(garden)
  for (const [idx, art] of garden.squares.entries()) await draw(people[idx % people.length]!, done.id, idx, art)
  await owner.unfold(done.id, false)
  return { quilt: open.id, inviteCode: open.inviteCode, finishedQuilt: done.id, viewToken: (await owner.quilt(done.id)).viewToken! }
}

/** Frees the squares that visitors took, once fewer than `atLeast` are left. Returns how many it freed. */
export async function freeUp(owner: Backend, id: string, atLeast = 3): Promise<number> {
  const { squares } = await owner.quilt(id)
  if (squares.filter(s => s.state === 'free').length >= atLeast) return 0
  const visitors = squares.filter(s => s.state !== 'free' && !TAKEN.includes(s.idx))
  for (const s of visitors) await owner.release(id, s.idx)
  return visitors.length
}

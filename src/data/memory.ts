import { blankArt, readArt, type Art } from '../lib/art'
import { seamsFor } from '../lib/seams'
import { Refused, type Backend, type Problem, type User } from './types'

/**
 * A stand-in for the real backend that keeps the same rules in memory. The
 * tests run one list of checks against both, so the two cannot drift apart.
 * It is never part of a normal build (see src/data/index.ts).
 */
type SquareRec = { state: 'free' | 'claimed' | 'done'; maker: string | null; name: string | null; hidden: boolean; art: Art | null; at: string | null }
type QuiltRec = {
  id: string; owner: string; title: string; recipient: string; message: string; cols: number; rows: number
  invite: string; view: string | null; status: 'open' | 'unfolded'; members: { user: string; name: string }[]; squares: SquareRec[]
  /** Squares each person saw an edge on and gave back. */
  givenBack: Record<string, number>
}
export type World = { users: (User & { password: string })[]; quilts: QuiltRec[] }
export const newWorld = (): World => ({ users: [], quilts: [] })

const no = (p: Problem): never => { throw new Refused(p) }
const id = () => crypto.randomUUID()
const copy = <T,>(v: T): T => structuredClone(v)

export function memoryBackend(world: World, changed: () => void = () => {}, start: string | null = null, remember: (user: string | null) => void = () => {}): Backend {
  let signedIn = start
  const me = (): string => signedIn ?? no('sign_in_first')
  const mine = (quilt: string): QuiltRec => {
    const user = me()
    const q = world.quilts.find(x => x.id === quilt)
    return q && q.members.some(m => m.user === user) ? q : no('not_found')
  }
  const open = (quilt: string): QuiltRec => {
    const q = world.quilts.find(x => x.id === quilt)
    return q?.status === 'open' ? q : no('already_unfolded')
  }
  const enter = (u: User): User => { signedIn = u.id; remember(u.id); changed(); return { id: u.id, email: u.email, name: u.name } }
  const oneAtATime = (q: QuiltRec, user: string) => { if (q.squares.some(s => s.maker === user && s.state === 'claimed')) no('finish_first') }
  const seams = (q: QuiltRec, idx: number) => seamsFor(idx, q.cols, q.rows, i => (q.squares[i]!.state === 'done' ? q.squares[i]!.art : null))
  const holds = (q: QuiltRec, user: string) => q.squares.some(s => s.maker === user)
  const countBack = (q: QuiltRec, user: string, idx: number) => {
    if (q.squares[idx]!.maker === user && seams(q, idx).length) q.givenBack[user] = (q.givenBack[user] ?? 0) + 1
  }

  return {
    async user() {
      const u = world.users.find(x => x.id === signedIn)
      return u ? { id: u.id, email: u.email, name: u.name } : null
    },
    async signUp(name, email, password) {
      if (password.length < 10) no('short_password')
      if (world.users.some(u => u.email === email)) no('email_taken')
      const u = { id: id(), name, email, password }
      world.users.push(u)
      return enter(u)
    },
    async signIn(email, password) {
      return enter(world.users.find(u => u.email === email && u.password === password) ?? no('bad_login'))
    },
    async signOut() { signedIn = null; remember(null) },
    async askReset() {},
    async reset() { no('link_expired') },

    async quilts() {
      const user = me()
      return world.quilts.filter(q => q.members.some(m => m.user === user)).reverse().map(q => ({
        id: q.id, title: q.title, recipient: q.recipient, cols: q.cols, rows: q.rows, status: q.status,
        mine: q.owner === user, done: q.squares.filter(s => s.state === 'done').length,
      }))
    },
    async createQuilt(n) {
      const user = me()
      if (world.quilts.filter(q => q.owner === user).length >= 30) no('too_many_quilts')
      const q: QuiltRec = {
        id: id(), owner: user, title: n.title.trim(), recipient: n.recipient.trim(), message: n.message.trim(), cols: n.cols, rows: n.rows,
        invite: id().replaceAll('-', '').slice(0, 24), view: null, status: 'open', members: [{ user, name: n.name.trim() }],
        squares: Array.from({ length: n.cols * n.rows }, () => ({ state: 'free', maker: null, name: null, hidden: false, art: null, at: null })),
        givenBack: {},
      }
      world.quilts.push(q)
      changed()
      return q.id
    },
    async quilt(quilt) {
      const q = mine(quilt)
      return {
        id: q.id, title: q.title, recipient: q.recipient, message: q.message, cols: q.cols, rows: q.rows, status: q.status,
        mine: q.owner === signedIn, inviteCode: q.invite, viewToken: q.view, members: q.members.filter(m => m.user === signedIn || m.user === q.owner || holds(q, m.user)).map(m => m.name),
        squares: q.squares.map((s, idx) => ({ idx, state: s.state, maker: s.name, mine: s.maker === signedIn, hidden: s.hidden, claimedAt: s.at })),
      }
    },
    async deleteQuilt(quilt) {
      const at = world.quilts.findIndex(q => q.id === quilt && q.owner === me())
      if (at < 0) no('not_yours_to_change')
      world.quilts.splice(at, 1)
      changed()
    },
    async invite(code) {
      const q = world.quilts.find(x => x.invite === code) ?? no('no_such_invite')
      return {
        title: q.title, recipient: q.recipient, organizer: q.members.find(m => m.user === q.owner)!.name,
        cols: q.cols, rows: q.rows, status: q.status, free: q.squares.filter(s => s.state === 'free').length,
      }
    },
    async join(code, name) {
      const user = me()
      const q = world.quilts.find(x => x.invite === code) ?? no('no_such_invite')
      if (q.members.some(m => m.user === user)) return q.id
      if (q.status !== 'open') no('already_unfolded')
      if (q.members.length >= 40) {
        const waiting = q.members.findIndex(m => m.user !== q.owner && !holds(q, m.user))
        if (waiting < 0) no('quilt_full')
        q.members.splice(waiting, 1)
      }
      q.members.push({ user, name: name.trim() })
      changed()
      return q.id
    },

    async claim(quilt, idx) {
      const user = me()
      const member = world.quilts.find(q => q.id === quilt)?.members.find(m => m.user === user) ?? no('not_a_member')
      const q = open(quilt)
      oneAtATime(q, user)
      if ((q.givenBack[user] ?? 0) >= 2) no('gave_back_twice')
      const s = q.squares[idx]
      if (s?.state !== 'free') return no('square_taken')
      Object.assign(s, { state: 'claimed', maker: user, name: member.name, art: blankArt(), at: new Date().toISOString() })
      changed()
    },
    async release(quilt, idx) {
      const user = me()
      const q = open(quilt)
      const s = q.squares[idx]
      if (!s || s.state === 'free' || (s.maker !== user && q.owner !== user)) return no('not_your_square')
      countBack(q, user, idx)
      Object.assign(s, { state: 'free', maker: null, name: null, art: null, at: null })
      changed()
    },
    async reopen(quilt, idx) {
      const user = me()
      const q = open(quilt)
      oneAtATime(q, user)
      const s = q.squares[idx]
      if (s?.maker !== user || s.state !== 'done') return no('not_your_square')
      s.state = 'claimed'
      s.at = new Date().toISOString()
      changed()
    },
    async finish(quilt, idx) {
      const user = me()
      const s = open(quilt).squares[idx]
      if (s?.maker !== user || s.state !== 'claimed') return no('not_your_square')
      if (!s.art?.marks.length) no('empty_square')
      s.state = 'done'
      changed()
    },
    async drawing(quilt, idx) {
      return (await this.drawings(quilt)).find(d => d.idx === idx)?.art ?? no('not_your_square')
    },
    async saveDrawing(quilt, idx, art) {
      const user = me()
      if (!readArt(copy(art))) no('unknown')
      const q = world.quilts.find(x => x.id === quilt)
      const s = q?.squares[idx]
      if (q?.status !== 'open' || s?.maker !== user || s.state !== 'claimed') return no('not_your_square')
      s.art = copy(art)
      changed()
    },
    async seams(quilt, idx) {
      const user = me()
      const q = world.quilts.find(x => x.id === quilt)
      if (!q || q.squares[idx]?.maker !== user) return []
      return copy(seams(q, idx))
    },
    async drawings(quilt) {
      const user = me()
      const q = world.quilts.find(x => x.id === quilt)
      if (!q) return []
      const seesAll = q.status === 'unfolded' && q.members.some(m => m.user === user)
      return copy(q.squares.flatMap((s, idx) =>
        s.art && (s.maker === user || (seesAll && s.state === 'done' && !s.hidden)) ? [{ idx, art: s.art }] : []))
    },
    async peek(quilt) {
      return { request: `GET /rest/drawings?select=idx,art&quilt_id=eq.${quilt}`, status: 200, rows: await this.drawings(quilt) }
    },
    async unfold(quilt, withGaps) {
      const user = me()
      const q = world.quilts.find(x => x.id === quilt && x.owner === user && x.status === 'open') ?? no('not_yours_to_unfold')
      const done = q.squares.filter(s => s.state === 'done').length
      if (!done) no('nothing_to_unfold')
      if (done < q.squares.length && !withGaps) no('not_finished')
      q.status = 'unfolded'
      q.view = id().replaceAll('-', '')
      changed()
    },
    async hide(quilt, idx, hidden) {
      const user = me()
      const q = world.quilts.find(x => x.id === quilt && x.owner === user && x.status === 'unfolded') ?? no('not_yours_to_change')
      const s = q.squares[idx]
      if (s?.state !== 'done') return no('not_yours_to_change')
      s.hidden = hidden
      changed()
    },
    async view(token) {
      const q = world.quilts.find(x => x.view === token && x.status === 'unfolded') ?? no('not_found')
      return copy({
        title: q.title, recipient: q.recipient, message: q.message, cols: q.cols, rows: q.rows,
        squares: q.squares.flatMap((s, idx) => (s.art && s.state === 'done' && !s.hidden ? [{ idx, maker: s.name, art: s.art }] : [])),
      })
    },
    async eraseMyWork() {
      const user = me()
      world.quilts = world.quilts.filter(q => q.owner !== user)
      for (const q of world.quilts) {
        q.squares.forEach((_, idx) => countBack(q, user, idx))
        q.members = q.members.filter(m => m.user !== user)
        for (const s of q.squares) if (s.maker === user) Object.assign(s, { state: 'free', maker: null, name: null, hidden: false, art: null, at: null })
      }
      changed()
    },
  }
}

import { createClient } from '@aws-amplifygen3/backend-client-js'
import { STRIP, readArt, readCloth, readMarks, type Art } from '../lib/art'
import type { Seam, Side } from '../lib/seams'
import { Refused, type Backend, type Finished, type FinishedSquare, type Invite, type Problem, type User } from './types'

const KNOWN: ReadonlySet<string> = new Set<Problem>([
  'sign_in_first', 'too_many_quilts', 'no_such_invite', 'already_unfolded', 'quilt_full', 'not_a_member', 'finish_first', 'gave_back_twice',
  'square_taken', 'not_your_square', 'empty_square', 'not_yours_to_unfold', 'nothing_to_unfold', 'not_finished', 'not_yours_to_change',
])

type AnyError = { code?: unknown; message?: unknown; status?: unknown }

function problemOf(e: AnyError, status?: number): Problem {
  const message = String(e.message ?? '')
  if (KNOWN.has(message)) return message as Problem
  const code = String(e.code ?? '')
  if (code === 'INVALID_EMAIL_OR_PASSWORD') return 'bad_login'
  if (code.startsWith('USER_ALREADY_EXISTS')) return 'email_taken'
  if (code === 'PASSWORD_TOO_SHORT' || code === 'PASSWORD_TOO_LONG') return 'short_password'
  if (code === 'INVALID_EMAIL') return 'bad_email'
  if (code === 'INVALID_TOKEN') return 'link_expired'
  if (code === '42501') return 'sign_in_first'
  if (code === '22P02') return 'not_found'
  const http = Number(status ?? e.status ?? 0)
  if (http === 429) return 'slow_down'
  if (http === 0 || http === 502 || http === 503 || http === 504) return 'offline'
  return 'unknown'
}

function unwrap<T>(r: { data: T; error: AnyError | null; status?: number }): NonNullable<T> {
  if (r.error) throw new Refused(problemOf(r.error, r.status))
  return r.data as NonNullable<T>
}

type SquareRow = { idx: number; state: 'free' | 'claimed' | 'done'; maker_id: string | null; maker_name: string | null; hidden: boolean; claimed_at: string | null }

export function amplifyBackend(url: string, key: string, options?: Parameters<typeof createClient>[2]): Backend {
  const client = createClient<any>(url, key, options)
  const { auth } = client

  const toUser = (u: { id: string; email?: string | null; name?: string | null }): User =>
    ({ id: u.id, email: u.email ?? '', name: u.name ?? '' })

  async function current(): Promise<User | null> {
    const r = await auth.getSession()
    if (r.error) throw new Refused(problemOf(r.error as AnyError))
    const u = r.data?.session?.user
    return u ? toUser(u) : null
  }
  async function me(): Promise<User> {
    const u = await current()
    if (!u) throw new Refused('sign_in_first')
    return u
  }
  const call = async (fn: string, args: Record<string, unknown>) => {
    const r = await client.rpc(fn, args)
    if (r.error) throw new Refused(problemOf(r.error, r.status))
    return r.data as unknown
  }

  return {
    user: current,
    async signUp(name, email, password) {
      unwrap(await auth.signUp.email({ name, email, password }) as never)
      return me()
    },
    async signIn(email, password) {
      unwrap(await auth.signIn.email({ email, password }) as never)
      return me()
    },
    async signOut() {
      const { error } = await auth.signOut()
      if (error) throw new Refused(problemOf(error as AnyError))
    },
    async askReset(email, returnTo) {
      const { error } = await auth.requestPasswordReset({ email, redirectTo: returnTo })
      if (error) throw new Refused(problemOf(error as AnyError))
    },
    async reset(token, password) {
      const { error } = await auth.resetPassword({ token, newPassword: password })
      if (error) throw new Refused(problemOf(error as AnyError))
    },

    async quilts() {
      const user = await me()
      const rows = unwrap(await client.from('quilts')
        .select('id, title, recipient, cols, rows, status, owner_id, squares(state)')
        .order('created_at', { ascending: false }).limit(200)) as any[]
      return rows.map(q => ({
        id: q.id, title: q.title, recipient: q.recipient, cols: q.cols, rows: q.rows, status: q.status,
        mine: q.owner_id === user.id, done: q.squares.filter((s: { state: string }) => s.state === 'done').length,
      }))
    },
    async createQuilt(q) {
      return String(await call('create_quilt', {
        p_title: q.title, p_recipient: q.recipient, p_message: q.message, p_cols: q.cols, p_rows: q.rows, p_name: q.name,
      }))
    },
    async quilt(id) {
      const user = await me()
      const q = unwrap(await client.from('quilts')
        .select('*, squares(idx, state, maker_id, maker_name, hidden, claimed_at), members(name, joined_at)')
        .eq('id', id).limit(1)) as any[]
      const row = q[0]
      if (!row) throw new Refused('not_found')
      return {
        id: row.id, title: row.title, recipient: row.recipient, message: row.message, cols: row.cols, rows: row.rows,
        status: row.status, mine: row.owner_id === user.id, inviteCode: row.invite_code, viewToken: row.view_token,
        squares: (row.squares as SquareRow[]).sort((a, b) => a.idx - b.idx).map(s => ({
          idx: s.idx, state: s.state, maker: s.maker_name, mine: s.maker_id === user.id, hidden: s.hidden, claimedAt: s.claimed_at,
        })),
        members: (row.members as { name: string; joined_at: string }[])
          .sort((a, b) => a.joined_at.localeCompare(b.joined_at)).map(m => m.name),
      }
    },
    async deleteQuilt(id) {
      const gone = unwrap(await client.from('quilts').delete().eq('id', id).select('id')) as unknown[]
      if (!gone.length) throw new Refused('not_yours_to_change')
    },
    async invite(code) {
      const v = await call('invite_preview', { p_code: code })
      if (!v) throw new Refused('no_such_invite')
      return v as Invite
    },
    async join(code, name) {
      return String(await call('join_quilt', { p_code: code, p_name: name }))
    },

    async claim(id, idx) { await call('claim_square', { p_quilt: id, p_idx: idx }) },
    async release(id, idx) { await call('release_square', { p_quilt: id, p_idx: idx }) },
    async reopen(id, idx) { await call('reopen_square', { p_quilt: id, p_idx: idx }) },
    async finish(id, idx) { await call('finish_square', { p_quilt: id, p_idx: idx }) },
    async drawing(id, idx) {
      const rows = unwrap(await client.from('drawings').select('art').eq('quilt_id', id).eq('idx', idx)) as { art: unknown }[]
      const art = readArt(rows[0]?.art)
      if (!art) throw new Refused('not_your_square')
      return art
    },
    async saveDrawing(id, idx, art) {
      const saved = unwrap(await client.from('drawings').update({ art }).eq('quilt_id', id).eq('idx', idx).select('idx')) as unknown[]
      if (!saved.length) throw new Refused('not_your_square')
    },
    async seams(id, idx) {
      const rows = unwrap(await client.from('seams').select('side, cloth, marks').eq('quilt_id', id).eq('for_idx', idx)) as
        { side: Side; cloth: unknown; marks: unknown }[]
      return rows.flatMap((r): Seam[] => {
        const cloth = readCloth(r.cloth), marks = readMarks(r.marks, STRIP)
        return cloth && marks ? [{ side: r.side, cloth, marks }] : []
      })
    },
    async drawings(id) { return (await this.peek(id)).rows },
    async peek(id) {
      const ask = client.from('drawings').select('idx, art').eq('quilt_id', id)
      // Taken from the request itself, so the screen cannot show a different question from the one that was asked.
      const { method, url: sent } = ask as unknown as { method: string; url: URL }
      const answer = await ask
      const rows = unwrap(answer) as { idx: number; art: unknown }[]
      return {
        request: `${method} ${sent.pathname}${decodeURIComponent(sent.search)}`,
        status: answer.status,
        rows: rows.flatMap(r => {
          const art = readArt(r.art)
          return art ? [{ idx: r.idx, art }] : []
        }),
      }
    },
    async unfold(id, withGaps) { await call('unfold_quilt', { p_quilt: id, p_with_gaps: withGaps }) },
    async hide(id, idx, hidden) { await call('hide_square', { p_quilt: id, p_idx: idx, p_hidden: hidden }) },
    async view(token) {
      const v = await call('view_quilt', { p_token: token }) as (Omit<Finished, 'squares'> & { squares: { idx: number; maker: string | null; art: unknown }[] }) | null
      if (!v) throw new Refused('not_found')
      return {
        ...v,
        squares: v.squares.flatMap((s): FinishedSquare[] => {
          const art = readArt(s.art)
          return art ? [{ idx: s.idx, maker: s.maker, art: art as Art }] : []
        }),
      }
    },
    async eraseMyWork() { await call('erase_my_work', {}) },
  }
}

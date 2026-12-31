import type { Art } from '../lib/art'
import type { Seam } from '../lib/seams'

export type User = { id: string; email: string; name: string }
export type QuiltCard = { id: string; title: string; recipient: string; cols: number; rows: number; status: 'open' | 'unfolded'; mine: boolean; done: number }
export type Square = { idx: number; state: 'free' | 'claimed' | 'done'; maker: string | null; mine: boolean; hidden: boolean; claimedAt: string | null }
export type Quilt = {
  id: string
  title: string
  recipient: string
  message: string
  cols: number
  rows: number
  status: 'open' | 'unfolded'
  mine: boolean
  inviteCode: string
  viewToken: string | null
  squares: Square[]
  members: string[]
}
export type Invite = { title: string; recipient: string; organizer: string; cols: number; rows: number; free: number; status: 'open' | 'unfolded' }
export type FinishedSquare = { idx: number; maker: string | null; art: Art }
export type Finished = { title: string; recipient: string; message: string; cols: number; rows: number; squares: FinishedSquare[] }
export type NewQuilt = { title: string; recipient: string; message: string; cols: number; rows: number; name: string }

export type Problem =
  | 'offline' | 'sign_in_first' | 'bad_login' | 'email_taken' | 'short_password' | 'bad_email' | 'slow_down' | 'link_expired'
  | 'too_many_quilts' | 'no_such_invite' | 'already_unfolded' | 'quilt_full' | 'not_a_member' | 'finish_first' | 'gave_back_twice'
  | 'square_taken' | 'not_your_square' | 'empty_square' | 'not_yours_to_unfold' | 'nothing_to_unfold'
  | 'not_finished' | 'not_yours_to_change' | 'not_found' | 'unknown'

export class Refused extends Error {
  constructor(readonly problem: Problem) {
    super(problem)
    this.name = 'Refused'
  }
}

/** A request for every drawing on a quilt, and what came back, as they were sent. */
export type Peek = { request: string; status: number; rows: { idx: number; art: Art }[] }

/** Everything the screens ask of the backend. Every call either resolves or throws `Refused`. */
export interface Backend {
  user(): Promise<User | null>
  signUp(name: string, email: string, password: string): Promise<User>
  signIn(email: string, password: string): Promise<User>
  signOut(): Promise<void>
  askReset(email: string, returnTo: string): Promise<void>
  reset(token: string, password: string): Promise<void>

  quilts(): Promise<QuiltCard[]>
  createQuilt(q: NewQuilt): Promise<string>
  quilt(id: string): Promise<Quilt>
  deleteQuilt(id: string): Promise<void>
  invite(code: string): Promise<Invite>
  join(code: string, name: string): Promise<string>

  claim(id: string, idx: number): Promise<void>
  release(id: string, idx: number): Promise<void>
  reopen(id: string, idx: number): Promise<void>
  finish(id: string, idx: number): Promise<void>
  drawing(id: string, idx: number): Promise<Art>
  saveDrawing(id: string, idx: number, art: Art): Promise<void>
  seams(id: string, idx: number): Promise<Seam[]>

  /** Asks for every drawing on a quilt and returns the ones that were handed over. */
  drawings(id: string): Promise<{ idx: number; art: Art }[]>
  /** The same question, with the request and the answer kept so they can be shown. */
  peek(id: string): Promise<Peek>
  unfold(id: string, withGaps: boolean): Promise<void>
  hide(id: string, idx: number, hidden: boolean): Promise<void>
  view(token: string): Promise<Finished>
  eraseMyWork(): Promise<void>
}

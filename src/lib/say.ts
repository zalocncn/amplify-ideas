import { Refused, type Problem } from '../data/types'

const WORDS: Record<Problem, string> = {
  offline: 'No connection to Slipstitch right now. Check your internet and try again in a moment.',
  sign_in_first: 'You are signed out. Sign in again to go on.',
  bad_login: 'That email and password do not match. Check both, or reset your password.',
  email_taken: 'There is already an account with this email. Sign in instead.',
  short_password: 'Use a password of at least 10 characters.',
  bad_email: 'That does not look like an email address.',
  slow_down: 'Too many tries in a short time. Wait a minute, then try again.',
  link_expired: 'This reset link no longer works. Ask for a new one.',
  too_many_quilts: 'You have 30 quilts, which is the most one person can keep. Delete one to start another.',
  no_such_invite: 'This invitation does not match any quilt. Ask for the link again: part of it may be missing.',
  already_unfolded: 'This quilt has been unfolded, so its squares can no longer change.',
  quilt_full: 'Many people are joining this quilt right now. Try again in a moment.',
  not_a_member: 'You are not part of this quilt. Open the invitation link to join.',
  finish_first: 'You already have a square in hand. Finish it or give it back first.',
  gave_back_twice: 'You have given back two squares on this quilt, so you cannot take another one.',
  square_taken: 'Somebody just took that square. Pick another one.',
  not_your_square: 'This square is not in your hands any more. Go back to the quilt to see who has it.',
  empty_square: 'There is nothing on this square yet. Draw something first.',
  not_yours_to_unfold: 'Only the person who started the quilt can unfold it.',
  nothing_to_unfold: 'No square is finished yet, so there is nothing to unfold.',
  not_finished: 'Some squares are not finished yet.',
  not_yours_to_change: 'Only the person who started the quilt can do that.',
  not_found: 'There is no quilt here. The link may be incomplete, or the quilt was deleted. If you had joined it, open your invitation link again.',
  unknown: 'That did not work. Try again in a moment.',
}

export const say = (e: unknown): string => WORDS[e instanceof Refused ? e.problem : 'unknown']
export const problem = (e: unknown): Problem => (e instanceof Refused ? e.problem : 'unknown')

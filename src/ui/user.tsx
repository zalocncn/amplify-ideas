import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { backend, online } from '../data'
import type { User } from '../data/types'
import { say } from '../lib/say'
import { SignIn } from '../pages/SignIn'
import { Heading, Problem, Waiting } from './bits'
import { Link } from './router'

type State = { user: User | null; busy: boolean; problem: string; set: (u: User | null) => void; retry: () => void }
const Context = createContext<State>({ user: null, busy: false, problem: '', set: () => {}, retry: () => {} })
export const useUser = () => useContext(Context)

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, set] = useState<User | null>(null)
  const [busy, setBusy] = useState(online)
  const [problem, setProblem] = useState('')
  const retry = useCallback(() => {
    if (!online) return
    setBusy(true); setProblem('')
    backend().then(b => b.user()).then(set, e => setProblem(say(e))).finally(() => setBusy(false))
  }, [])
  useEffect(retry, [retry])
  return <Context value={{ user, busy, problem, set, retry }}>{children}</Context>
}

/** Shows its children to signed-in people, and the sign-in form to everybody else. */
export function SignedIn({ why, children }: { why: string; children: (user: User) => ReactNode }) {
  const { user, busy, problem, retry } = useUser()
  if (!online) return (
    <section className="page narrow">
      <Heading title="On one device">This copy of Slipstitch works on one device</Heading>
      <p>Shared quilts are switched off here. You can still make one by passing a single phone or tablet around.</p>
      <Link className="button main" href="/device">Start on this device</Link>
    </section>
  )
  if (busy) return <Waiting what="Checking who you are" />
  if (problem) return <section className="page narrow"><Heading title="No connection">Slipstitch cannot be reached</Heading><Problem retry={retry}>{problem}</Problem><p>Meanwhile, <Link href="/device">passing one phone around</Link> works without a connection.</p></section>
  return user ? children(user) : <SignIn why={why} />
}

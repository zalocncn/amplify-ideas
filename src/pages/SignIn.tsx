import { useState, type FormEvent } from 'react'
import { backend } from '../data'
import { problem as problemOf, say } from '../lib/say'
import { Heading, Problem } from '../ui/bits'
import { Link, go } from '../ui/router'
import { useUser } from '../ui/user'

export function SignIn({ why }: { why?: string }) {
  const { set } = useUser()
  const [mode, setMode] = useState<'up' | 'in' | 'forgot'>(why ? 'up' : 'in')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [sent, setSent] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setProblem('')
    try {
      const b = await backend()
      if (mode === 'forgot') {
        await b.askReset(email.trim(), `${location.origin}/reset`)
        setSent(true)
      } else {
        set(mode === 'up' ? await b.signUp(name.trim(), email.trim(), password) : await b.signIn(email.trim(), password))
        if (location.pathname === '/sign-in') go('/quilts', true)
      }
    } catch (err) {
      setProblem(say(err))
      if (problemOf(err) === 'email_taken') setMode('in')
    } finally { setBusy(false) }
  }
  const to = (m: typeof mode) => { setMode(m); setProblem(''); setSent(false) }

  return (
    <section className="page narrow">
      <Heading title={mode === 'up' ? 'Create an account' : 'Sign in'}>{mode === 'up' ? 'Create an account' : mode === 'in' ? 'Sign in' : 'Reset your password'}</Heading>
      {why && mode !== 'forgot' && <p>{why}</p>}
      {sent ? <p role="status">If there is an account for {email.trim()}, a link to choose a new password is on its way. Check your spam folder too.</p> : (
        <form onSubmit={submit}>
          {mode === 'up' && <label>Your name, as the others know you<input required maxLength={40} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>}
          <label>Email<input required type="email" autoComplete="email" maxLength={200} value={email} onChange={e => setEmail(e.target.value)} /></label>
          {mode !== 'forgot' && <label>Password{mode === 'up' && <span className="hint">At least 10 characters</span>}
            <input required type="password" minLength={mode === 'up' ? 10 : 1} maxLength={128} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} /></label>}
          {problem && <Problem>{problem}</Problem>}
          <button className="main" disabled={busy}>{busy ? 'One moment' : mode === 'up' ? 'Create account' : mode === 'in' ? 'Sign in' : 'Email me a link'}</button>
          {mode === 'up' && <p className="small">By creating an account you agree to the <Link href="/terms">terms</Link>. The <Link href="/privacy">privacy page</Link> says what is kept.</p>}
        </form>
      )}
      <div className="row">
        {mode !== 'in' && <button className="quiet" onClick={() => to('in')}>I have an account</button>}
        {mode !== 'up' && <button className="quiet" onClick={() => to('up')}>Create an account</button>}
        {mode === 'in' && <button className="quiet" onClick={() => to('forgot')}>I forgot my password</button>}
      </div>
    </section>
  )
}

export function Reset() {
  const token = new URLSearchParams(location.search).get('token') ?? ''
  const [password, setPassword] = useState('')
  const [state, setState] = useState<'ask' | 'busy' | 'done'>('ask')
  const [problem, setProblem] = useState(token ? '' : 'This reset link no longer works. Ask for a new one.')
  return (
    <section className="page narrow">
      <Heading title="Choose a new password">Choose a new password</Heading>
      {state === 'done' ? <><p role="status">Your password is changed.</p><Link className="button main" href="/sign-in">Sign in</Link></> : (
        <form onSubmit={async e => {
          e.preventDefault()
          setState('busy'); setProblem('')
          try { await (await backend()).reset(token, password); setState('done') } catch (err) { setProblem(say(err)); setState('ask') }
        }}>
          <label>New password<span className="hint">At least 10 characters</span><input required type="password" minLength={10} maxLength={128} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
          {problem && <Problem>{problem}</Problem>}
          <button className="main" disabled={state === 'busy' || !token}>Change password</button>
        </form>
      )}
    </section>
  )
}

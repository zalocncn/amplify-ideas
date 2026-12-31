import { useEffect, useState } from 'react'
import { backend } from '../data'
import type { Invite, QuiltCard, User } from '../data/types'
import { say } from '../lib/say'
import { Ask, Heading, Problem, Waiting } from '../ui/bits'
import { Link, go } from '../ui/router'
import { SizePicker } from '../ui/SizePicker'
import { useUser } from '../ui/user'
import { SignIn } from './SignIn'

export function Quilts() {
  const [quilts, setQuilts] = useState<QuiltCard[] | null>(null)
  const [problem, setProblem] = useState('')
  const load = () => { setProblem(''); backend().then(b => b.quilts()).then(setQuilts, e => setProblem(say(e))) }
  useEffect(load, [])
  return (
    <section className="page">
      <div className="bar"><Heading title="Your quilts">Your quilts</Heading><Link className="button main" href="/new">Start a quilt</Link></div>
      {problem ? <Problem retry={load}>{problem}</Problem> : !quilts ? <Waiting what="Fetching your quilts" /> : quilts.length === 0 ? (
        <div className="empty">
          <h2>No quilts yet</h2>
          <p>Start one for somebody, or open an invitation link and it will show up here.</p>
        </div>
      ) : (
        <ul className="quilt-list">
          {quilts.map(q => (
            <li key={q.id}><Link href={`/q/${q.id}`}>
              <Progress cols={q.cols} rows={q.rows} done={q.done} open={q.status === 'unfolded'} />
              <span><strong>{q.title}</strong><span>For {q.recipient}</span>
                <span className="small">{q.status === 'unfolded' ? 'Unfolded' : `${q.done} of ${q.cols * q.rows} squares done`}{q.mine ? ', started by you' : ''}</span></span>
            </Link></li>
          ))}
        </ul>
      )}
    </section>
  )
}

const Progress = ({ cols, rows, done, open }: { cols: number; rows: number; done: number; open: boolean }) => (
  <svg viewBox={`0 0 ${cols * 10} ${rows * 10}`} width="72" height={(72 * rows) / cols} aria-hidden="true">
    {Array.from({ length: cols * rows }, (_, i) => (
      <rect key={i} x={(i % cols) * 10 + 0.5} y={Math.floor(i / cols) * 10 + 0.5} width="9" height="9" rx="0.8" fill={i < done ? (open ? ['#de4a2f', '#f5b52e', '#2f7a53', '#8dbbe3', '#f1a3b8'][i % 5] : '#25306b') : '#d5dcea'} />
    ))}
  </svg>
)

export function NewQuilt({ user }: { user: User }) {
  const [f, setF] = useState({ title: '', recipient: '', message: '', name: user.name.slice(0, 40), cols: 3, rows: 3 })
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  return (
    <section className="page narrow">
      <Heading title="Start a quilt">Start a quilt</Heading>
      <form onSubmit={async e => {
        e.preventDefault()
        setBusy(true); setProblem('')
        try { go(`/q/${await (await backend()).createQuilt(f)}`, true) } catch (err) { setProblem(say(err)); setBusy(false) }
      }}>
        <label>Who is it for?<span className="hint">A first name is enough</span><input required pattern=".*\S.*" maxLength={40} value={f.recipient} onChange={e => setF({ ...f, recipient: e.target.value })} autoComplete="off" /></label>
        <label>Name of the quilt<span className="hint">Everyone you invite sees this, so it can set a theme: “Things June will miss”</span><input required pattern=".*\S.*" maxLength={60} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} autoComplete="off" /></label>
        <label>A note for the end<span className="hint">Optional. Shown when the quilt is unfolded, up to 280 characters</span><textarea rows={3} maxLength={280} value={f.message} onChange={e => setF({ ...f, message: e.target.value })} /></label>
        <SizePicker value={f} onChange={s => setF({ ...f, ...s })} />
        <label>Your name on it<input required pattern=".*\S.*" maxLength={40} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} autoComplete="name" /></label>
        {problem && <Problem>{problem}</Problem>}
        <button className="main" disabled={busy}>{busy ? 'One moment' : 'Make the quilt'}</button>
      </form>
    </section>
  )
}

export function Join({ code }: { code: string }) {
  const { user, busy: asking, problem: unknown, retry } = useUser()
  const [invite, setInvite] = useState<Invite | null>(null)
  const [problem, setProblem] = useState('')
  const [name, setName] = useState(user?.name.slice(0, 40) ?? '')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (user) setName(n => n || user.name.slice(0, 40)) }, [user])
  const load = () => { setProblem(''); backend().then(b => b.invite(code)).then(setInvite, e => setProblem(say(e))) }
  useEffect(load, [code])
  if (!invite) return problem
    ? <section className="page narrow"><Heading title="Invitation">This invitation did not open</Heading><Problem retry={load}>{problem}</Problem></section>
    : <Waiting what="Opening your invitation" />
  const total = invite.cols * invite.rows
  return (<>
    <section className="page narrow">
      <Heading title={`Invitation: ${invite.title}`}>{invite.organizer} saved you a square</Heading>
      <p className="lead">“{invite.title}”, a quilt of {total} squares for {invite.recipient}.</p>
      {invite.status === 'unfolded' ? <p>It has been unfolded already, so no more squares can be added.</p> : <>
        <p>{invite.free === 0 ? 'Every square is taken right now, but one may be given back.' : `${invite.free} of ${total} squares are still free.`} You draw one and see only the edges beside it. Nobody sees the whole until {invite.organizer} unfolds it, so keep it a secret from {invite.recipient}.</p>
        {user && (
          <form onSubmit={async e => {
            e.preventDefault()
            setBusy(true); setProblem('')
            try { go(`/q/${await (await backend()).join(code, name)}`, true) } catch (err) { setProblem(say(err)); setBusy(false) }
          }}>
            <label>Your name on the quilt<input required pattern=".*\S.*" maxLength={40} value={name} onChange={e => setName(e.target.value)} autoComplete="name" /></label>
            {problem && <Problem>{problem}</Problem>}
            <button className="main" disabled={busy}>Join the quilt</button>
          </form>
        )}
        {unknown && <Problem retry={retry}>{unknown}</Problem>}
      </>}
    </section>
    {invite.status === 'open' && !user && !asking && !unknown && <SignIn why="So your square is kept, and nobody else can open it." />}
  </>)
}

/** Enough to find an account by, and nothing that says whose it is. */
const reference = (u: User) => u.id.slice(0, 8)

export function Account({ user }: { user: User }) {
  const { set } = useUser()
  const [asking, setAsking] = useState(false)
  const [said, setSaid] = useState('')
  const [problem, setProblem] = useState('')
  const out = async () => { try { await (await backend()).signOut(); set(null); go('/') } catch (e) { setProblem(say(e)) } }
  return (
    <section className="page narrow">
      <Heading title="Your account">Your account</Heading>
      <p>Signed in as {user.name} ({user.email}).</p>
      <button className="second" onClick={out}>Sign out</button>
      <h2>Erase what you made</h2>
      <p>Deletes the quilts you started, with everybody’s squares on them, and empties your squares on other people’s quilts. Your sign-in stays, so you can start fresh.</p>
      <button className="danger" onClick={() => setAsking(true)}>Erase my drawings and quilts</button>
      {said && <p role="status">{said}</p>}
      {problem && <Problem>{problem}</Problem>}
      <h2>Remove the sign-in too</h2>
      <p>Erase everything first. Then follow the steps on the <Link href="/privacy">privacy page</Link>, which asks for this account reference: <strong className="reference">{reference(user)}</strong></p>
      <Ask open={asking} title="Erase everything you made?" yes="Erase it all" danger onClose={() => setAsking(false)} onYes={async () => {
        try { await (await backend()).eraseMyWork(); setSaid('Done. Your quilts and drawings are gone.') } catch (e) { setProblem(say(e)) }
      }}><p>There is no way to bring it back.</p></Ask>
    </section>
  )
}

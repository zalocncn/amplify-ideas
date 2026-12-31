import '@fontsource-variable/grandstander'
import '@fontsource/atkinson-hyperlegible/400.css'
import '@fontsource/atkinson-hyperlegible/700.css'
import './style.css'
import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { online } from './data'
import { Board, DrawSquare } from './pages/Board'
import { Device } from './pages/Device'
import { Home } from './pages/Home'
import { Privacy, Terms } from './pages/Legal'
import { Account, Join, NewQuilt, Quilts } from './pages/Quilts'
import { Reset } from './pages/SignIn'
import { Example, View } from './pages/View'
import { Heading } from './ui/bits'
import { Link, usePath } from './ui/router'
import { SignedIn, UserProvider, useUser } from './ui/user'

function Page({ path }: { path: string }) {
  const { user, busy } = useUser()
  const [, first, second, third] = path.split('/')
  const only = path.split('/').filter(Boolean).length
  if (path === '/') return <Home />
  if (only === 1) switch (first) {
    case 'device': return <Device />
    case 'example': return <Example />
    case 'privacy': return <Privacy />
    case 'terms': return <Terms />
    case 'reset': return <Reset />
    case 'sign-in': return user ? <Account user={user} /> : <SignedIn why="">{() => null}</SignedIn>
    case 'quilts': return <SignedIn why="Your quilts are kept with your account.">{() => <Quilts />}</SignedIn>
    case 'new': return <SignedIn why="So your quilt is still here when you come back, and so nobody else can unfold it.">{u => <NewQuilt user={u} />}</SignedIn>
    case 'account': return <SignedIn why="">{u => <Account user={u} />}</SignedIn>
  }
  if (first === 'join' && second && only === 2) return (
    <>
      {online && !busy && <Join code={second} user={user} />}
      {!user && <SignedIn why="So your square is kept, and nobody else can open it.">{() => null}</SignedIn>}
    </>
  )
  if (first === 'v' && second && only === 2 && online) return <View key={second} token={second} />
  if (first === 'q' && second && only === 2) return <SignedIn why="This quilt belongs to an account.">{() => <Board key={second} id={second} />}</SignedIn>
  if (first === 'q' && second && third && /^\d{1,2}$/.test(third) && only === 3) return <SignedIn why="This square belongs to an account.">{() => <DrawSquare key={`${second}/${third}`} id={second} idx={+third} />}</SignedIn>
  return (
    <section className="page narrow">
      <Heading title="Page not found">There is no page here</Heading>
      <p>The address may be mistyped.</p>
      <Link className="button main" href="/">Go to the start</Link>
    </section>
  )
}

function Shell() {
  const path = usePath()
  const { user } = useUser()
  return (
    <>
      <a className="skip" href="#content">Skip to the page</a>
      <header className="top no-print">
        <Link href="/" className="logo"><svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><path d="M0 0H40L20 20Z" fill="#f5b52e" /><path d="M40 0V40L20 20Z" fill="#de4a2f" /><path d="M40 40H0L20 20Z" fill="#25306b" /><path d="M0 40V0L20 20Z" fill="#8dbbe3" /></svg>Slipstitch</Link>
        <nav aria-label="Main">
          <Link href="/example">Example</Link>
          {online && (user ? <><Link href="/quilts">Your quilts</Link><Link href="/account">Account</Link></> : <Link href="/sign-in">Sign in</Link>)}
        </nav>
      </header>
      <main id="content"><Page path={path} /></main>
      <footer className="no-print">
        <p>Slipstitch: a slip stitch is the hidden one that joins two pieces of cloth.</p>
        <nav aria-label="Small print"><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></nav>
      </footer>
    </>
  )
}

class Mishap extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  override render() {
    return this.state.broken
      ? <main className="page narrow"><h1>Something tore</h1><p>The page stopped working. Loading it again usually fixes it, and saved squares are safe.</p><button className="main" onClick={() => location.assign('/')}>Load it again</button></main>
      : this.props.children
  }
}

const root = document.getElementById('root')!
// Pages that put this app inside a frame could trick people into pressing things.
if (window.top !== window.self) root.innerHTML = `<p class="page"><a href="/" target="_blank" rel="noopener">Open Slipstitch in its own tab</a></p>`
else createRoot(root).render(<StrictMode><Mishap><UserProvider><Shell /></UserProvider></Mishap></StrictMode>)

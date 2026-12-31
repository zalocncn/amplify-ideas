import { useEffect, useRef, useState, type ReactNode } from 'react'
import { backend, online } from '../data'
import type { Finished } from '../data/types'
import { exampleQuilt } from '../lib/example'
import { say } from '../lib/say'
import { Heading, Problem, Waiting } from '../ui/bits'
import { UnfoldingQuilt, makersOf, savePicture } from '../ui/QuiltGrid'
import { Link } from '../ui/router'

export function FinishedQuilt({ quilt, play = false, actions, children }: { quilt: Finished; play?: boolean; actions?: ReactNode; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [names, setNames] = useState(false)
  const [problem, setProblem] = useState('')
  const box = useRef<HTMLDivElement>(null)
  // The people who drew it do not press anything: it lies folded for a moment, then turns.
  useEffect(() => {
    if (!play) return
    const t = setTimeout(() => setOpen(true), 1500)
    return () => clearTimeout(t)
  }, [play])
  return (
    <section className="page finished">
      <div className="finished-words">
        <Heading title={`${quilt.title}, for ${quilt.recipient}`}>For {quilt.recipient}</Heading>
        <p className="lead">{open ? quilt.title : `${quilt.squares.length} squares, each drawn by somebody who could not see the others.`}</p>
        {open && quilt.message && <p className="message">{quilt.message}</p>}
        {open && <p className="makers">Drawn by {makersOf(quilt)}.</p>}
        <div className="row no-print">
          {!open && <button className="main big" onClick={() => setOpen(true)}>Unfold it</button>}
          {open && <>
            <button className="main" onClick={() => box.current && savePicture(box.current, quilt).then(() => setProblem(''), () => setProblem('The picture could not be saved in this browser. Printing it to a PDF works too.'))}>Save as a picture</button>
            <button className="second" onClick={() => print()}>Print</button>
            <button className="quiet" aria-pressed={names} onClick={() => setNames(!names)}>{names ? 'Hide names' : 'Who drew what?'}</button>
          </>}
          {actions}
        </div>
        {problem && <Problem>{problem}</Problem>}
        {children}
      </div>
      <div ref={box} className="finished-quilt"><UnfoldingQuilt quilt={quilt} open={open} names={names} /></div>
    </section>
  )
}

export const Example = () => (
  <FinishedQuilt quilt={exampleQuilt()}>
    <p className="small no-print">An example with made-up names. <Link href={online ? '/new' : '/device'}>Start your own quilt</Link></p>
  </FinishedQuilt>
)

export function View({ token }: { token: string }) {
  const [quilt, setQuilt] = useState<Finished | null>(null)
  const [problem, setProblem] = useState('')
  const load = () => { setProblem(''); backend().then(b => b.view(token)).then(setQuilt, e => setProblem(say(e))) }
  useEffect(load, [token])
  if (quilt) return <FinishedQuilt quilt={quilt} />
  if (problem) return <section className="page narrow"><Heading title="Not found">This quilt did not open</Heading><Problem retry={load}>{problem}</Problem></section>
  return <Waiting what="Fetching your quilt" />
}

import { useEffect, useState } from 'react'
import { online } from '../data'
import { exampleQuilt } from '../lib/example'
import { seamsFor } from '../lib/seams'
import { Heading } from '../ui/bits'
import { ClothFill, Folded, Marks, Patch } from '../ui/Patch'
import { UnfoldingQuilt } from '../ui/QuiltGrid'
import { Link } from '../ui/router'

const quilt = exampleQuilt()

export function Home() {
  const [open, setOpen] = useState(false)
  useEffect(() => { const t = setTimeout(() => setOpen(true), 900); return () => clearTimeout(t) }, [])
  return (
    <>
      <section className="hero">
        <div className="hero-words">
          <Heading title="One picture, drawn by everyone">Everyone draws one square. Nobody sees the picture until the end.</Heading>
          <p>For the person who always ends up organizing the group card. Send one link. Each friend draws a square and sees only the edges beside it. Then you unfold the whole thing together.</p>
          <div className="row">
            <Link className="button main" href={online ? '/new' : '/device'}>Start a quilt</Link>
            {online && <Link className="button second" href="/device">Pass one phone around</Link>}
          </div>
          {online && <p className="small">Passing one phone around needs no account.</p>}
        </div>
        <figure className="hero-quilt">
          <UnfoldingQuilt quilt={quilt} open={open} />
          <figcaption>
            <span>An example: nine squares, nine people.</span>
            <button className="quiet" onClick={() => setOpen(!open)}>{open ? 'Fold it up' : 'Unfold it'}</button>
          </figcaption>
        </figure>
      </section>

      <section className="why">
        <h2>Twelve people write “Best wishes!” on the same card</h2>
        <p>They are not lazy. A card with other people’s jokes already on it is hard to follow. A square of your own is easier: draw what you like, and pick up the lines your neighbors left hanging. That is how the picture ends up belonging to all of you.</p>
      </section>

      <section className="steps">
        <h2>How a quilt gets made</h2>
        <ol>
          <li>
            <SeamPicture />
            <h3>Draw your square</h3>
            <p>You see a sliver of each finished square beside yours, where the lines cross over. The rest stays hidden. If you would rather not draw, press shapes onto patterned cloth.</p>
          </li>
          <li>
            <div className="mini"><Folded /><Folded /><Folded /><Patch art={quilt.squares[7]!.art} aria-hidden="true" /></div>
            <h3>Wait for the others</h3>
            <p>Finished squares are folded shut. You can open your own. Nobody can open anybody else’s, and that includes the person who started the quilt.</p>
          </li>
          <li>
            <div className="mini">{[3, 4, 6, 7].map(i => <Patch key={i} art={quilt.squares[i]!.art} aria-hidden="true" />)}</div>
            <h3>Unfold it</h3>
            <p>The squares turn over one after another. Send the link to the person it is for, save it as a picture, or print it and put it on a wall.</p>
          </li>
        </ol>
      </section>

      <section className="close">
        <h2>Somebody is leaving, turning seventy, or home sick</h2>
        <div className="row">
          <Link className="button main" href={online ? '/new' : '/device'}>Start a quilt</Link>
          <Link className="button second" href="/example">See the example as June got it</Link>
        </div>
      </section>
    </>
  )
}

/** What the person drawing the middle square of the example would have seen. */
function SeamPicture() {
  const seams = seamsFor(4, 3, 3, i => (i === 3 || i === 1 ? quilt.squares[i]!.art : null))
  return (
    <svg viewBox="-150 -150 1164 1164" className="seam-picture" role="img" aria-label="A blank square with a sliver of two neighbors showing above and to the left">
      <defs><clipPath id="hn"><rect y="880" width="1000" height="120" /></clipPath><clipPath id="hw"><rect x="880" width="120" height="1000" /></clipPath></defs>
      {seams.map(s => <g key={s.side} transform={s.side === 'n' ? 'translate(0 -1014)' : 'translate(-1014 0)'} clipPath={`url(#h${s.side})`}><ClothFill cloth={s.cloth} /><Marks marks={s.marks} /></g>)}
      <rect width="1000" height="1000" fill="#f8f4e6" /><rect x="26" y="26" width="948" height="948" fill="none" stroke="#1b2350" strokeOpacity="0.3" strokeWidth="6" strokeDasharray="26 20" strokeLinecap="round" />
    </svg>
  )
}

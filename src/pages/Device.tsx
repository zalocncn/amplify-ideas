import { useState, type FormEvent } from 'react'
import { deviceFinished, loadDevice, saveDevice, type DeviceQuilt } from '../data/device'
import { blankArt, type Art } from '../lib/art'
import { seamsFor } from '../lib/seams'
import { Ask, Heading } from '../ui/bits'
import { Editor } from '../ui/Editor'
import { SizePicker } from '../ui/SizePicker'
import { FinishedQuilt } from './View'

/** One phone or tablet, handed from person to person. Nothing leaves the device. */
export function Device() {
  const [quilt, setQuilt] = useState<DeviceQuilt | null>(loadDevice)
  const [drawing, setDrawing] = useState(false)
  const [maker, setMaker] = useState('')
  const [kept, setKept] = useState(true)
  const [asking, setAsking] = useState(false)
  const keep = (q: DeviceQuilt | null) => { setQuilt(q); setKept(saveDevice(q)) }

  if (!quilt) return <Setup onStart={q => { keep(q) }} />
  const total = quilt.cols * quilt.rows
  const next = quilt.squares.length
  const again = <button className="quiet" onClick={() => setAsking(true)}>Start over</button>
  const ask = <Ask open={asking} title="Start over?" yes="Throw this quilt away" danger onClose={() => setAsking(false)} onYes={() => { setDrawing(false); keep(null) }}><p>The {next === 1 ? 'square' : `${next} squares`} drawn so far will be gone for good.</p></Ask>

  if (quilt.unfolded) return <FinishedQuilt quilt={deviceFinished(quilt)} actions={again} startOpen={false}>{ask}</FinishedQuilt>

  if (next === total) return (
    <section className="page narrow center">
      <Heading title="Ready to unfold">All {total} squares are done</Heading>
      <p>Get everybody around the screen first.</p>
      <button className="main big" onClick={() => keep({ ...quilt, unfolded: true })}>Unfold the quilt</button>
    </section>
  )

  if (!drawing) return (
    <section className="page narrow">
      <Heading key={next} title={`Square ${next + 1} of ${total}`}>{next === 0 ? 'Who draws first?' : 'Pass it to the next person'}</Heading>
      <p>Square {next + 1} of {total}. {next > 0 && 'The last square is folded shut. Only its edges will show.'}</p>
      <form onSubmit={e => { e.preventDefault(); setDrawing(true) }}>
        <label>Your name<input required maxLength={40} value={maker} onChange={e => setMaker(e.target.value)} autoComplete="off" /></label>
        <button className="main">I have it, show me my square</button>
      </form>
      {!kept && <p className="problem" role="alert">This browser is not keeping the quilt. Leave the tab open until you are finished.</p>}
      {next > 0 && <div className="row">{again}</div>}
      {ask}
    </section>
  )

  const art = quilt.draft ?? blankArt()
  return (
    <section className="page wide">
      <div className="bar">
        <Heading title={`${maker}’s square`}>{maker}’s square</Heading>
        <button className="main" disabled={!art.marks.length} onClick={() => {
          keep({ ...quilt, squares: [...quilt.squares, { maker: maker.trim(), art }], draft: null })
          setMaker(''); setDrawing(false)
        }}>Fold it and pass it on</button>
      </div>
      <Editor key={next} start={art} seams={seamsFor(next, quilt.cols, quilt.rows, i => quilt.squares[i]?.art ?? null)} onChange={(draft: Art) => keep({ ...quilt, draft })} />
    </section>
  )
}

function Setup({ onStart }: { onStart: (q: DeviceQuilt) => void }) {
  const [recipient, setRecipient] = useState('')
  const [title, setTitle] = useState('')
  const [size, setSize] = useState({ cols: 2, rows: 2 })
  const start = (e: FormEvent) => {
    e.preventDefault()
    onStart({ title: title.trim() || 'Our quilt', recipient: recipient.trim(), ...size, squares: [], draft: null, unfolded: false })
  }
  return (
    <section className="page narrow">
      <Heading title="Pass one phone around">Pass one phone around</Heading>
      <p>Good for a party, a classroom or a kitchen table. No account, and the drawings stay on this device.</p>
      <form onSubmit={start}>
        <label>Who is it for?<input required maxLength={40} value={recipient} onChange={e => setRecipient(e.target.value)} autoComplete="off" /></label>
        <label>Name of the quilt<span className="hint">Optional</span><input maxLength={60} value={title} onChange={e => setTitle(e.target.value)} autoComplete="off" /></label>
        <SizePicker value={size} onChange={setSize} />
        <button className="main">Start</button>
      </form>
    </section>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { backend } from '../data'
import type { Finished, Peek, Quilt, Square } from '../data/types'
import type { Art } from '../lib/art'
import { problem as problemOf, say } from '../lib/say'
import type { Seam } from '../lib/seams'
import { Ask, CopyLink, Heading, Problem, Waiting } from '../ui/bits'
import { Editor } from '../ui/Editor'
import { useNews } from '../ui/news'
import { Folded, Patch } from '../ui/Patch'
import { QuiltFrame } from '../ui/QuiltGrid'
import { Link, go } from '../ui/router'
import { FinishedQuilt } from './View'

export function Board({ id }: { id: string }) {
  const [quilt, setQuilt] = useState<Quilt | null>(null)
  const [art, setArt] = useState<Map<number, Art>>(new Map())
  const [problem, setProblem] = useState('')
  const [broken, setBroken] = useState('')
  const [peek, setPeek] = useState<Peek | null>(null)
  const [ask, setAsk] = useState<'unfold' | 'delete' | Square | null>(null)

  const load = useCallback(async () => {
    try {
      const b = await backend()
      const [q, d] = await Promise.all([b.quilt(id), b.drawings(id)])
      setQuilt(q); setArt(new Map(d.map(x => [x.idx, x.art]))); setBroken('')
    } catch (e) { setBroken(say(e)) }
  }, [id])
  useEffect(() => { void load() }, [load])

  useNews(quilt?.status === 'open', () => void load())

  const act = async (work: () => Promise<void>) => {
    setProblem('')
    try { await work() } catch (e) { setProblem(say(e)); void load() }
  }

  if (!quilt) return broken
    ? <section className="page narrow"><Heading title="Quilt">This quilt did not open</Heading><Problem retry={load}>{broken}</Problem><Link href="/quilts">Back to your quilts</Link></section>
    : <Waiting what="Laying out the quilt" />

  const total = quilt.squares.length
  const done = quilt.squares.filter(s => s.state === 'done').length
  const inHand = quilt.squares.find(s => s.mine && s.state === 'claimed')
  const remove = quilt.mine && <button className="quiet" onClick={() => setAsk('delete')}>Delete this quilt</button>
  const removeAsk = (
    <Ask open={ask === 'delete'} title="Delete this quilt?" yes="Delete it for everyone" danger onClose={() => setAsk(null)} onYes={() => act(async () => { await (await backend()).deleteQuilt(id); go('/quilts', true) })}>
      <p>All {total} squares go with it, and the links stop working.</p>
    </Ask>
  )

  if (quilt.status === 'unfolded') {
    const finished: Finished = {
      title: quilt.title, recipient: quilt.recipient, message: quilt.message, cols: quilt.cols, rows: quilt.rows,
      squares: quilt.squares.flatMap(s => { const a = art.get(s.idx); return a && s.state === 'done' && !s.hidden ? [{ idx: s.idx, maker: s.maker, art: a }] : [] }),
    }
    const hideable = quilt.squares.filter(s => s.state === 'done')
    return (
      <FinishedQuilt quilt={finished} play actions={remove}>
        <div className="no-print">
          <CopyLink label={`Link for ${quilt.recipient}. Anyone who has it can see the quilt, without an account.`} url={`${location.origin}/v/${quilt.viewToken}`} />
          {quilt.mine && (
            <details><summary>Take a square off</summary>
              <p>If something on the quilt should not be there, you can leave that square plain. The person who drew it can still see it.</p>
              <ul className="plain">{hideable.map(s => (
                <li key={s.idx}><label className="check"><input type="checkbox" checked={!s.hidden} onChange={() => act(async () => { await (await backend()).hide(id, s.idx, !s.hidden); await load() })} />{s.maker ?? 'Somebody'}, row {Math.floor(s.idx / quilt.cols) + 1}, square {(s.idx % quilt.cols) + 1}</label></li>
              ))}</ul>
            </details>
          )}
          {problem && <Problem>{problem}</Problem>}
        </div>
        {removeAsk}
      </FinishedQuilt>
    )
  }

  const where = (s: Square) => `Row ${Math.floor(s.idx / quilt.cols) + 1}, square ${(s.idx % quilt.cols) + 1}`
  return (
    <section className="page board">
      <div className="board-words">
        <Heading title={quilt.title}>{quilt.title}</Heading>
        <p className="lead">For {quilt.recipient}. {done} of {total} squares done.</p>
        {broken && <Problem retry={load}>{broken}</Problem>}
        {problem && <Problem>{problem}</Problem>}
        {inHand
          ? <div className="next"><p>You have a square in hand.</p><Link className="button main" href={`/q/${id}/${inHand.idx}`}>Go on drawing</Link></div>
          : done < total && <p className="next">Pick a free square. One beside a finished square shows you its edge.</p>}
        <CopyLink label="Invitation link. Send it to everyone who should draw." url={`${location.origin}/join/${quilt.inviteCode}`} />
        <p className="small">On this quilt: {quilt.members.join(', ')}.</p>
        <div className="peek">
          <button className="second" onClick={() => act(async () => setPeek(await (await backend()).peek(id)))}>Try to peek</button>
          {peek && <>
            <p role="status">You asked for all {total} squares. You were handed {peek.rows.length === 0 ? 'none' : peek.rows.length === 1 ? 'one: your own' : `${peek.rows.length}: your own`}. {quilt.mine ? 'Starting the quilt does not get you a look either.' : 'Nobody gets the rest before the unfolding.'}</p>
            <dl className="sent">
              <dt>What was asked</dt><dd><code>{peek.request}</code></dd>
              <dt>What came back ({peek.status}, {peek.rows.length} {peek.rows.length === 1 ? 'row' : 'rows'})</dt><dd><code>{answer(peek)}</code></dd>
            </dl>
          </>}
        </div>
        {quilt.mine && (
          <div className="row">
            <button className="main" disabled={done === 0} onClick={() => setAsk('unfold')}>Unfold the quilt</button>
            {remove}
          </div>
        )}
      </div>

      <div className="board-quilt">
        <QuiltFrame cols={quilt.cols} rows={quilt.rows} label="The quilt so far">
          {quilt.squares.map(s => {
            const mineArt = s.mine ? art.get(s.idx) : undefined
            return (
              <div key={s.idx} className={`cell ${s.state}${s.mine ? ' yours' : ''}`}>
                {mineArt ? <Patch art={mineArt} aria-hidden="true" /> : s.state === 'done' && <Folded />}
                {s.state === 'free' && (
                  <button className="take" disabled={!!inHand} onClick={() => act(async () => { await (await backend()).claim(id, s.idx); go(`/q/${id}/${s.idx}`) })} aria-label={`${where(s)}: take this square`}>{inHand ? 'Free' : 'Take this square'}</button>
                )}
                {s.state !== 'free' && <span className="tag">{s.mine ? 'Yours' : s.maker}{s.state === 'claimed' && !s.mine && ', still drawing'}</span>}
                {s.mine && s.state === 'claimed' && <Link className="over" href={`/q/${id}/${s.idx}`} aria-label={`${where(s)}: go on drawing`} />}
                {s.mine && s.state === 'done' && !inHand && <button className="over" aria-label={`${where(s)}: change your square`} onClick={() => act(async () => { await (await backend()).reopen(id, s.idx); go(`/q/${id}/${s.idx}`) })}><span>Change</span></button>}
                {quilt.mine && !s.mine && s.state !== 'free' && <button className="free-up" aria-label={`${where(s)}: free up ${s.maker}’s square`} onClick={() => setAsk(s)}>Free up</button>}
              </div>
            )
          })}
        </QuiltFrame>
      </div>

      <Ask open={ask === 'unfold'} title={done < total ? `${total - done} ${total - done === 1 ? 'square is' : 'squares are'} not finished` : 'Unfold the quilt?'} yes="Unfold it now" onClose={() => setAsk(null)}
        onYes={() => act(async () => { await (await backend()).unfold(id, done < total); await load() })}>
        <p>{done < total ? 'They will stay plain cloth. ' : ''}After this nobody can draw any more, and everyone on the quilt sees the whole picture.</p>
      </Ask>
      <Ask open={typeof ask === 'object' && ask !== null} title="Free up this square?" yes="Free it up" danger onClose={() => setAsk(null)}
        onYes={() => { const s = ask as Square; void act(async () => { await (await backend()).release(id, s.idx); await load() }) }}>
        <p>Whatever {typeof ask === 'object' && ask ? ask.maker : ''} drew on it is thrown away, and somebody else can take it.</p>
      </Ask>
      {removeAsk}
    </section>
  )
}

const answer = ({ rows }: Peek) => {
  const all = JSON.stringify(rows)
  return all.length > 170 ? `${all.slice(0, 170)}… ${(all.length - 170).toLocaleString('en-US')} more characters` : all
}

export function DrawSquare({ id, idx }: { id: string; idx: number }) {
  const [loaded, setLoaded] = useState<{ art: Art; seams: Seam[] } | null>(null)
  const [problem, setProblem] = useState('')
  const [save, setSave] = useState<'saved' | 'saving' | 'failed'>('saved')
  const [empty, setEmpty] = useState(true)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const waiting = useRef<Art | null>(null)
  const running = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const load = () => {
    setProblem('')
    backend().then(async b => {
      const [art, seams] = await Promise.all([b.drawing(id, idx), b.seams(id, idx)])
      setLoaded({ art, seams }); setEmpty(art.marks.length === 0)
    }).catch(e => setProblem(say(e)))
  }
  useEffect(load, [id, idx])

  // A neighbour may finish while this square is being drawn. Only the strips are
  // taken over; the drawing in hand is left alone. A failed look tries again later.
  useNews(loaded !== null, () => {
    backend().then(b => b.seams(id, idx)).then(seams => setLoaded(l => l && (JSON.stringify(l.seams) === JSON.stringify(seams) ? l : { ...l, seams })), () => {})
  })

  /** Sends the newest drawing, one save at a time, and tries again after a failure. */
  const flush = useCallback(async (): Promise<void> => {
    clearTimeout(timer.current)
    if (running.current) await running.current.catch(() => {})
    const art = waiting.current
    if (!art) return
    waiting.current = null
    setSave('saving')
    running.current = backend().then(b => b.saveDrawing(id, idx, art))
    try {
      await running.current
      setSave(waiting.current ? 'saving' : 'saved')
    } catch (e) {
      waiting.current ??= art
      setSave('failed')
      if (problemOf(e) === 'offline' || problemOf(e) === 'unknown') timer.current = setTimeout(() => void flush().catch(() => {}), 4000)
      else setProblem(say(e))
      throw e
    } finally { running.current = null }
  }, [id, idx])
  const changed = (art: Art) => {
    waiting.current = art
    setEmpty(art.marks.length === 0); setSave('saving')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush().catch(() => {}), 700)
  }
  useEffect(() => {
    const leave = () => { if (document.hidden) void flush().catch(() => {}) }
    const warn = (e: BeforeUnloadEvent) => { if (waiting.current || running.current) e.preventDefault() }
    document.addEventListener('visibilitychange', leave)
    addEventListener('beforeunload', warn)
    return () => { document.removeEventListener('visibilitychange', leave); removeEventListener('beforeunload', warn); void flush().catch(() => {}) }
  }, [flush])

  const finish = async () => {
    setBusy(true); setProblem('')
    try { await flush(); await (await backend()).finish(id, idx); go(`/q/${id}`, true) } catch (e) { setProblem(say(e)); setBusy(false) }
  }

  if (!loaded) return problem
    ? <section className="page narrow"><Heading title="Square">This square did not open</Heading><Problem retry={load}>{problem}</Problem><Link href={`/q/${id}`}>Back to the quilt</Link></section>
    : <Waiting what="Threading the needle" />
  return (
    <section className="page wide">
      <div className="bar">
        <Heading title="Your square">Your square</Heading>
        <span className={`saved ${save}`} role="status">{save === 'saved' ? 'Saved' : save === 'saving' ? 'Saving' : 'Not saved yet. Trying again'}</span>
        <Link className="button quiet" href={`/q/${id}`}>Back to the quilt</Link>
        <button className="main" disabled={empty || busy} onClick={finish}>{busy ? 'One moment' : 'Finish and fold it'}</button>
      </div>
      {problem && <Problem>{problem}</Problem>}
      <Editor start={loaded.art} seams={loaded.seams} onChange={changed} />
      <button className="quiet" onClick={() => setAsking(true)}>Give this square back</button>
      <Ask open={asking} title="Give this square back?" yes="Give it back" danger onClose={() => setAsking(false)} onYes={async () => {
        clearTimeout(timer.current); waiting.current = null
        try { await (await backend()).release(id, idx); go(`/q/${id}`, true) } catch (e) { setProblem(say(e)) }
      }}><p>What you drew on it is thrown away, and somebody else can take it.{loaded.seams.length > 0 && ' You can do this twice on a quilt. After that you cannot take another square, because each one shows you an edge.'}</p></Ask>
    </section>
  )
}

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { CLOTHS, MAX_MARKS, MAX_NUMBERS, PATTERNS, SIZE, WIDTHS, clamp, inPieces, pathOf, simplify, type Art, type Mark } from '../lib/art'
import { threads, type Seam, type Side } from '../lib/seams'
import { STAMPS, press } from '../lib/stamps'
import { ClothFill, Marks, Stitches } from './Patch'

const GAP = 14
const MARGIN = 150
/** Where a neighbour's strip is moved to, so it lies just outside this square. */
const SHIFT: Record<Side, [number, number]> = { n: [0, -SIZE - GAP], s: [0, SIZE + GAP], w: [-SIZE - GAP, 0], e: [SIZE + GAP, 0] }
const STRIP: Record<Side, [number, number, number, number]> = { n: [0, 880, 1000, 120], s: [0, 0, 1000, 120], w: [880, 0, 120, 1000], e: [0, 0, 120, 1000] }
const PLACE: Record<Side, string> = { n: 'above', s: 'below', w: 'to the left', e: 'to the right' }

type Tool = 'draw' | 'stamp' | 'cloth'

const numbers = (marks: Mark[]) => marks.reduce((n, m) => n + m.p.length, 0)

export function Editor({ start, seams, onChange }: { start: Art; seams: Seam[]; onChange: (art: Art) => void }) {
  const [past, setPast] = useState<Art[]>([])
  const [art, setArt] = useState(start)
  const [future, setFuture] = useState<Art[]>([])
  const [tool, setTool] = useState<Tool>('draw')
  const [colour, setColour] = useState(0)
  const [width, setWidth] = useState<number>(WIDTHS[1].w)
  const [stamp, setStamp] = useState(0)
  const [size, setSize] = useState(130)
  const [turn, setTurn] = useState(0)
  const [needle, setNeedle] = useState({ x: 500, y: 500 })
  const [byKey, setByKey] = useState(false)
  const [said, setSaid] = useState('')
  const [full, setFull] = useState(false)

  const svg = useRef<SVGSVGElement>(null)
  const live = useRef<SVGPathElement>(null)
  const line = useRef<number[] | null>(null)
  /** The finger, pen or mouse that is drawing. Any other one is ignored until it lifts. */
  const hand = useRef<number | null>(null)

  const change = (next: Art) => {
    if (next.marks.length > MAX_MARKS || numbers(next.marks) > MAX_NUMBERS) { setFull(true); return }
    setFull(false)
    setPast(p => [...p.slice(-99), art])
    setFuture([])
    setArt(next)
    onChange(next)
  }
  const undo = () => {
    const prev = past.at(-1)
    if (!prev) return
    setPast(past.slice(0, -1)); setFuture([art, ...future]); setArt(prev); setFull(false); onChange(prev)
  }
  const redo = () => {
    const next = future[0]
    if (!next) return
    setFuture(future.slice(1)); setPast([...past, art]); setArt(next); onChange(next)
  }

  const showLine = () => live.current?.setAttribute('d', line.current && line.current.length >= 4 ? pathOf({ c: colour, w: width, f: 0, p: line.current }) : '')
  const endLine = () => {
    const p = line.current
    line.current = null
    showLine()
    if (!p) return
    if (p.length === 2) p.push(clamp(p[0]! + 1), p[1]!)
    const marks = inPieces(simplify(p)).map((piece): Mark => ({ c: colour, w: width, f: 0, p: piece }))
    if (marks.length) change({ ...art, marks: [...art.marks, ...marks] })
  }
  const putStamp = (x: number, y: number) => change({ ...art, marks: [...art.marks, ...press(stamp, x, y, size, turn, colour)] })

  const at = (e: { clientX: number; clientY: number }) => {
    const box = svg.current!.getBoundingClientRect()
    const span = SIZE + MARGIN * 2
    return [
      clamp(Math.round(((e.clientX - box.left) / box.width) * span - MARGIN)),
      clamp(Math.round(((e.clientY - box.top) / box.height) * span - MARGIN)),
    ] as const
  }
  const down = (e: PointerEvent) => {
    if (e.button || tool === 'cloth') return
    e.preventDefault()
    if (hand.current !== null) {
      // A second finger means a pinch or a resting palm, not a drawing.
      line.current = null
      showLine()
      return
    }
    hand.current = e.pointerId
    svg.current!.setPointerCapture(e.pointerId)
    svg.current!.focus({ preventScroll: true })
    setByKey(false)
    const [x, y] = at(e)
    if (tool === 'stamp') return putStamp(x, y)
    line.current = [x, y]
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== hand.current || !line.current || byKey) return
    for (const c of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) {
      const [x, y] = at(c)
      const p = line.current
      if (Math.hypot(x - p[p.length - 2]!, y - p[p.length - 1]!) >= 3) p.push(x, y)
    }
    showLine()
  }

  const up = (e: PointerEvent) => {
    if (e.pointerId !== hand.current) return
    hand.current = null
    endLine()
  }

  const keys = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo() }
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const step = e.shiftKey ? 100 : 25
    const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const d = by[e.key]
    if (d) {
      e.preventDefault()
      setByKey(true)
      const next = { x: clamp(needle.x + d[0]), y: clamp(needle.y + d[1]) }
      setNeedle(next)
      if (line.current) { line.current.push(next.x, next.y); showLine() }
      setSaid(`${Math.round(next.x / 10)} across, ${Math.round(next.y / 10)} down`)
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      setByKey(true)
      if (tool === 'stamp') { putStamp(needle.x, needle.y); setSaid(`${STAMPS[stamp]!.name} placed`) }
      else if (tool === 'draw') {
        if (line.current) { endLine(); setSaid('Line ended') }
        else { line.current = [needle.x, needle.y]; setSaid('Line started. Move with the arrow keys, then press Space to end it.') }
      }
    } else if (e.key === 'Escape' && line.current) { line.current = null; showLine(); setSaid('Line dropped') }
  }

  // A line in hand is dropped when the tool changes under it.
  useEffect(() => { line.current = null; live.current?.setAttribute('d', '') }, [tool])

  const ends = threads(seams, art.marks)
  const loose = ends.filter(t => !t.caught).length
  const dot = (t: (typeof ends)[number]): [number, number] =>
    t.side === 'n' ? [t.at, -GAP / 2] : t.side === 's' ? [t.at, SIZE + GAP / 2] : t.side === 'w' ? [-GAP / 2, t.at] : [SIZE + GAP / 2, t.at]

  return (
    <div className="editor">
      <div className="hoop">
        <svg
          ref={svg} className={`canvas ${tool}`} viewBox={`${-MARGIN} ${-MARGIN} ${SIZE + MARGIN * 2} ${SIZE + MARGIN * 2}`}
          tabIndex={0} role="application" aria-label="Your square. Arrow keys move the needle. Space starts and ends a line, or places a shape." aria-describedby="threads"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={keys}
        >
          <defs>
            <clipPath id="square"><rect width={SIZE} height={SIZE} /></clipPath>
            {seams.map(s => { const [x, y, w, h] = STRIP[s.side]; return <clipPath key={s.side} id={`strip-${s.side}`}><rect x={x} y={y} width={w} height={h} /></clipPath> })}
          </defs>
          {seams.map(s => (
            <g key={s.side} transform={`translate(${SHIFT[s.side].join(' ')})`} clipPath={`url(#strip-${s.side})`} data-seam={s.side}>
              <ClothFill cloth={s.cloth} />
              <Marks marks={s.marks} />
            </g>
          ))}
          <g clipPath="url(#square)">
            <ClothFill cloth={art.cloth} />
            <Marks marks={art.marks} />
            <path ref={live} fill="none" stroke={CLOTHS[colour]!.hex} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <Stitches />
          {ends.map(t => {
            const [x, y] = dot(t)
            return <circle key={`${t.side}${t.at}`} cx={x} cy={y} r="17" fill={t.caught ? '#1b2350' : '#fff'} stroke="#1b2350" strokeWidth="8" data-thread={t.caught ? 'caught' : 'loose'} />
          })}
          {byKey && tool !== 'cloth' && <g transform={`translate(${needle.x} ${needle.y})`}><circle r="26" fill="none" stroke="#fff" strokeWidth="14" /><circle r="26" fill="none" stroke="#1b2350" strokeWidth="6" /><circle r="5" fill="#1b2350" /></g>}
        </svg>
        <p id="threads" className="threads" role="status">
          {seams.length === 0 ? 'No finished square touches this one yet, so there is nothing to match. Lines that run off the edge will be there for the next person.'
            : ends.length === 0 ? `You can see the edge of the square ${seams.map(s => PLACE[s.side]).join(' and ')}. No line crosses over.`
              : loose === 0 ? (ends.length === 1 ? 'The loose thread is picked up.' : `All ${ends.length} loose threads are picked up.`)
                : `${ends.length - loose} of ${ends.length} loose threads picked up. Start a line at a white dot to carry on what your neighbor drew.`}
        </p>
        <span className="hidden" role="status">{said}</span>
      </div>

      <div className="tools">
        <div className="tabs" role="group" aria-label="Tool">
          {([['draw', 'Draw'], ['stamp', 'Shapes'], ['cloth', 'Cloth']] as const).map(([t, name]) =>
            <button key={t} aria-pressed={tool === t} onClick={() => setTool(t)}>{name}</button>)}
        </div>

        <fieldset className="colours">
          <legend>{tool === 'cloth' ? 'Color of the cloth' : 'Color of the thread'}</legend>
          {CLOTHS.map((c, i) => {
            const on = tool === 'cloth' ? art.cloth.c === i : colour === i
            return <button key={c.name} className="swatch" style={{ background: c.hex }} aria-label={c.name} aria-pressed={on} title={c.name}
              onClick={() => (tool === 'cloth' ? art.cloth.c !== i && change({ ...art, cloth: { ...art.cloth, c: i } }) : setColour(i))} />
          })}
        </fieldset>

        {tool === 'draw' && (
          <fieldset className="choices"><legend>Thickness</legend>
            {WIDTHS.map(w => <button key={w.w} aria-pressed={width === w.w} onClick={() => setWidth(w.w)}>
              <svg viewBox="0 0 48 24" width="48" height="24" aria-hidden="true"><path d="M8 12H40" stroke="currentColor" strokeWidth={3 + w.w / 5} strokeLinecap="round" /></svg>{w.name}</button>)}
          </fieldset>
        )}
        {tool === 'stamp' && <>
          <fieldset className="choices shapes"><legend>Shape</legend>
            {STAMPS.map((s, i) => <button key={s.name} aria-pressed={stamp === i} aria-label={s.name} title={s.name} onClick={() => setStamp(i)}>
              <svg viewBox="0 0 1000 1000" width="34" height="34" aria-hidden="true"><Marks marks={press(i, 500, 500, 420, 0, colour === 7 ? 11 : colour)} /></svg></button>)}
          </fieldset>
          <label className="slide">Size<input type="range" min="40" max="420" step="10" value={size} onChange={e => setSize(+e.target.value)} /></label>
          <label className="slide">Turn<input type="range" min="0" max="15" value={turn} onChange={e => setTurn(+e.target.value)} /></label>
        </>}
        {tool === 'cloth' && (
          <fieldset className="choices shapes"><legend>Print</legend>
            {PATTERNS.map((name, i) => <button key={name} aria-pressed={art.cloth.p === i} aria-label={name} title={name} onClick={() => art.cloth.p !== i && change({ ...art, cloth: { ...art.cloth, p: i } })}>
              <svg viewBox="0 0 300 300" width="44" height="44" aria-hidden="true"><ClothFill cloth={{ c: art.cloth.c, p: i }} /></svg></button>)}
          </fieldset>
        )}

        <div className="row">
          <button className="quiet" onClick={undo} disabled={!past.length}>Undo</button>
          <button className="quiet" onClick={redo} disabled={!future.length}>Redo</button>
          <button className="quiet" onClick={() => change({ ...art, marks: [] })} disabled={!art.marks.length}>Clear</button>
        </div>
        {full && <p className="problem" role="alert">This square is full of stitches. Undo something to add more.</p>}
      </div>
    </div>
  )
}

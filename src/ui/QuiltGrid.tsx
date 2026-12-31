import type { CSSProperties, ReactNode } from 'react'
import type { Finished } from '../data/types'
import { CLOTHS } from '../lib/art'
import { Folded, Patch } from './Patch'

export function QuiltFrame({ cols, rows, children, label }: { cols: number; rows: number; children: ReactNode; label?: string }) {
  return (
    <div className="quilt" style={{ '--cols': cols, '--rows': rows } as CSSProperties} role={label ? 'group' : undefined} aria-label={label}>
      {children}
    </div>
  )
}

/** Everybody who drew, once each. */
export const makersOf = (quilt: Finished) => [...new Set(quilt.squares.map(s => s.maker).filter(Boolean))].join(', ')

/** The whole quilt, folded or open. Squares turn over one after another. */
export function UnfoldingQuilt({ quilt, open, onSquare, names = false }: { quilt: Finished; open: boolean; onSquare?: (idx: number) => void; names?: boolean }) {
  const total = quilt.cols * quilt.rows
  const makers = makersOf(quilt)
  return (
    <div className="quilt-wrap" role="img" aria-label={open ? `${quilt.title}: ${quilt.squares.length} squares, drawn by ${makers}` : `A folded quilt of ${total} squares`}>
      <QuiltFrame cols={quilt.cols} rows={quilt.rows}>
        {Array.from({ length: total }, (_, idx) => {
          const s = quilt.squares.find(x => x.idx === idx)
          return (
            <div key={idx} className={`turn${open ? ' turned' : ''}`} style={{ '--i': (idx % quilt.cols) + Math.floor(idx / quilt.cols) } as CSSProperties} onClick={onSquare && (() => onSquare(idx))}>
              <Folded className="turn-back" />
              {s ? <Patch art={s.art} className="turn-front" aria-hidden="true" /> : <PlainPatch />}
              {names && open && s?.maker && <span className="maker">{s.maker}</span>}
            </div>
          )
        })}
      </QuiltFrame>
    </div>
  )
}

const PlainPatch = () => (
  <svg viewBox="0 0 1000 1000" className="turn-front" aria-hidden="true"><rect width="1000" height="1000" fill={CLOTHS[11]!.hex} /></svg>
)

/** The quilt as one picture, for saving and printing. */
export async function savePicture(node: HTMLElement, quilt: Finished): Promise<void> {
  const cell = 800
  const edge = 60
  const footer = 190
  const canvas = document.createElement('canvas')
  canvas.width = quilt.cols * cell + edge * 2
  canvas.height = quilt.rows * cell + edge * 2 + footer
  const g = canvas.getContext('2d')
  if (!g) throw new Error('No canvas')
  g.fillStyle = '#25306b'
  g.fillRect(0, 0, canvas.width, canvas.height)
  const patches = node.querySelectorAll<SVGSVGElement>('.turn-front')
  for (let i = 0; i < patches.length; i++) {
    const copy = patches[i]!.cloneNode(true) as SVGSVGElement
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    copy.setAttribute('width', String(cell))
    copy.setAttribute('height', String(cell))
    copy.removeAttribute('class')
    const image = new Image()
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
    await image.decode()
    g.drawImage(image, edge + (i % quilt.cols) * cell, edge + Math.floor(i / quilt.cols) * cell, cell, cell)
  }
  g.fillStyle = '#f8f4e6'
  g.textBaseline = 'middle'
  const fit = (text: string, font: string, size: number) => {
    do g.font = `${font.replace('SIZE', String(size))}`
    while (g.measureText(text).width > canvas.width - edge * 2 && (size -= 2) > 16)
  }
  const base = canvas.height - footer - edge / 2
  fit(`${quilt.title}, for ${quilt.recipient}`, '700 SIZEpx "Grandstander Variable", sans-serif', 64)
  g.fillText(`${quilt.title}, for ${quilt.recipient}`, edge, base + 60)
  const makers = `Drawn by ${makersOf(quilt)}`
  fit(makers, 'SIZEpx "Atkinson Hyperlegible", sans-serif', 38)
  g.fillText(makers, edge, base + 135)
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error('No picture')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${quilt.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'quilt'}.png`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

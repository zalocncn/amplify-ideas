import { useEffect, useRef, useState, type ReactNode } from 'react'

/** Sets the page title and moves the reader to the new heading when the page changes. */
export function Heading({ children, title }: { children: ReactNode; title: string }) {
  const h = useRef<HTMLHeadingElement>(null)
  useEffect(() => { document.title = `${title} | Slipstitch` }, [title])
  useEffect(() => { h.current?.focus({ preventScroll: true }) }, [])
  return <h1 ref={h} tabIndex={-1}>{children}</h1>
}

export const Problem = ({ children, retry }: { children: ReactNode; retry?: () => void }) => (
  <div className="problem" role="alert">
    <p>{children}</p>
    {retry && <button className="quiet" onClick={retry}>Try again</button>}
  </div>
)

export const Waiting = ({ what }: { what: string }) => (
  <div className="waiting" role="status"><span className="needle" aria-hidden="true" />{what}</div>
)

export function CopyLink({ url, label }: { url: string; label: string }) {
  const [said, setSaid] = useState('')
  const field = useRef<HTMLInputElement>(null)
  return (
    <div className="copy">
      <label>{label}<input ref={field} readOnly value={url} onFocus={e => e.target.select()} /></label>
      <button className="second" onClick={async () => {
        try { await navigator.clipboard.writeText(url); setSaid('Copied') }
        catch { field.current?.select(); setSaid('Press copy on your keyboard') }
        setTimeout(() => setSaid(''), 3000)
      }}>Copy link</button>
      <span role="status" className="said">{said}</span>
    </div>
  )
}

/** A question before something that cannot be undone. */
export function Ask({ open, title, children, yes, danger, onYes, onClose }: { open: boolean; title: string; children: ReactNode; yes: string; danger?: boolean; onYes: () => void; onClose: () => void }) {
  const d = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open && !d.current?.open) d.current?.showModal()
    if (!open && d.current?.open) d.current.close()
  }, [open])
  return (
    <dialog ref={d} onClose={onClose} aria-label={title}>
      <h2>{title}</h2>
      {children}
      <div className="row">
        <button className={danger ? 'danger' : 'main'} onClick={() => { onClose(); onYes() }}>{yes}</button>
        <button className="quiet" onClick={onClose}>Keep it as it is</button>
      </div>
    </dialog>
  )
}

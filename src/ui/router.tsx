import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react'

const listeners = new Set<() => void>()
const tell = () => listeners.forEach(l => l())
addEventListener('popstate', tell)

export function go(to: string, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to)
  tell()
  scrollTo(0, 0)
}

export const usePath = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l) }, () => location.pathname)

export function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a href={href} {...rest} onClick={e => {
      onClick?.(e)
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      e.preventDefault()
      go(href)
    }} />
  )
}

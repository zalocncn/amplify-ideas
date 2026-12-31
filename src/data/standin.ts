import { memoryBackend, newWorld, type World } from './memory'
import type { Backend } from './types'

/** Test builds only (`vite build --mode standin`): the in-memory backend, kept in this browser between pages. */
export function standin(): Backend {
  const saved = localStorage.getItem('standin')
  const world: World = saved ? JSON.parse(saved) : newWorld()
  // Another tab may be another person: take over what it changed.
  addEventListener('storage', e => { if (e.key === 'standin' && e.newValue) Object.assign(world, JSON.parse(e.newValue)) })
  return memoryBackend(world, () => localStorage.setItem('standin', JSON.stringify(world)),
    localStorage.getItem('standin-user'),
    user => (user ? localStorage.setItem('standin-user', user) : localStorage.removeItem('standin-user')))
}

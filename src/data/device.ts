import { readArt, type Art } from '../lib/art'
import type { Finished } from './types'

/** A quilt that lives on this device only and is passed from hand to hand. */
export type DeviceQuilt = {
  title: string
  recipient: string
  cols: number
  rows: number
  /** Finished squares in the order they were drawn; the next one is up. */
  squares: { maker: string; art: Art }[]
  /** The square being drawn, so a closed tab loses nothing. */
  draft: Art | null
  unfolded: boolean
}

const KEY = 'slipstitch-device-quilt'

export function loadDevice(): DeviceQuilt | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as DeviceQuilt | null
    if (!v || typeof v.title !== 'string' || typeof v.recipient !== 'string' || !Array.isArray(v.squares)) return null
    if (![2, 3, 4].includes(v.cols) || ![2, 3, 4].includes(v.rows) || v.squares.length > v.cols * v.rows) return null
    const squares = v.squares.map(s => ({ maker: String(s.maker).slice(0, 40), art: readArt(s.art) }))
    if (squares.some(s => !s.art)) return null
    return { ...v, squares: squares as DeviceQuilt['squares'], draft: readArt(v.draft), unfolded: v.unfolded === true }
  } catch {
    return null
  }
}

/** False when the browser has no room or no storage (some private windows). The quilt still works until the tab closes. */
export function saveDevice(q: DeviceQuilt | null): boolean {
  try {
    if (q) localStorage.setItem(KEY, JSON.stringify(q))
    else localStorage.removeItem(KEY)
    return true
  } catch {
    return false
  }
}

export const deviceFinished = (q: DeviceQuilt): Finished => ({
  title: q.title, recipient: q.recipient, message: '', cols: q.cols, rows: q.rows,
  squares: q.squares.map((s, idx) => ({ idx, maker: s.maker, art: s.art })),
})

import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** The Chromium named in CHROMIUM, or the newest one Playwright has installed. */
export function browserPath() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM
  for (const cache of [join(homedir(), 'Library/Caches/ms-playwright'), join(homedir(), '.cache/ms-playwright')]) {
    const dirs = existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse() : []
    for (const d of dirs) for (const p of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell'])
      if (existsSync(join(cache, d, p))) return join(cache, d, p)
  }
  return undefined
}

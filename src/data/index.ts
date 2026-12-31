import type { Backend } from './types'

const url = import.meta.env.AMPLIFY_BACKEND_URL as string
const key = import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY as string

/** False on a copy of the site that has no backend. One-device quilts and the example still work there. */
export const online = import.meta.env.MODE === 'standin' || Boolean(url && key)

let ready: Promise<Backend> | undefined

/** The backend client, loaded when a screen first needs it. */
export function backend(): Promise<Backend> {
  ready ??= import.meta.env.MODE === 'standin'
    ? import('./standin').then(m => m.standin())
    : import('./amplify').then(m => m.amplifyBackend(url, key))
  return ready
}

// Fills a running Slipstitch with two made-up quilts to look at.
//   npm run demo -- --backend <backend address> --key <publishable key> --site <site address>
//   npm run demo -- --free     frees the squares visitors took, when few are left
// The address and key are public values. The made-up organizer's sign-in is
// created here and kept in .secrets/demo.json, which is never committed.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { runnerImport } from 'vite'

const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1] }
const FILE = '.secrets/demo.json'
const { module: { amplifyBackend, makeDemo, freeUp, patiently } } = await runnerImport('./demo/make.ts')

if (process.argv.includes('--free')) {
  if (!existsSync(FILE)) throw new Error(`${FILE} is missing. Make the demo first.`)
  const d = JSON.parse(readFileSync(FILE, 'utf8'))
  const owner = amplifyBackend(d.backend, d.key)
  await patiently(() => owner.signIn(d.email, d.password))
  console.log(`${await freeUp(owner, d.quilt)} squares freed`)
} else {
  const [backend, key, site] = ['--backend', '--key', '--site'].map(arg)
  if (!backend || !key || !site) throw new Error('Needs --backend, --key and --site.')
  if (existsSync(FILE)) throw new Error(`${FILE} exists, so a demo was made before. Move that file away to make another.`)
  let organizer
  const demo = await makeDemo(async name => {
    const b = amplifyBackend(backend, key)
    const email = `demo-${randomUUID()}@example.com`, password = randomUUID()
    await patiently(() => b.signUp(name, email, password))
    organizer ??= { email, password }
    return b
  })
  mkdirSync('.secrets', { recursive: true })
  writeFileSync(FILE, JSON.stringify({ backend, key, ...organizer, ...demo }, null, 2), { mode: 0o600 })
  const home = site.replace(/\/$/, '')
  console.log(`Invitation, with free squares beside finished ones: ${home}/join/${demo.inviteCode}\nFinished quilt: ${home}/v/${demo.viewToken}`)
}

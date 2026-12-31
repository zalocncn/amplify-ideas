// Made-up quilts for a running Slipstitch.
//
//   npm run demo -- --backend <backend address> --key <publishable key> --site <site address>
//       makes three quilts with free squares and one finished quilt, and prints their links
//   npm run demo -- --daily
//       frees squares on the demo quilts where few are left, then opens the finished quilt in a browser
//   npm run demo -- --film --backend ... --key ... --site ...
//       makes two quilts to film, with the sign-ins to use. --signins <file> keeps them in another file
//   npm run demo -- --film-done
//       deletes them, so a link that can be read in the video opens nothing
//
// The address and key are public values. The sign-ins made here belong to
// made-up people and are kept in .secrets/, which is never committed.
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { runnerImport } from 'vite'
import { browserPath } from '../tests/browser/chromium.mjs'

const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1] }
const has = name => process.argv.includes(name)
const DEMO = '.secrets/demo.json', FILM = arg('--signins') ?? '.secrets/film.json'
const { module: { amplifyBackend, makeDemo, makeFilm, freeUp, patiently } } = await runnerImport('./demo/make.ts')

const read = file => {
  if (!existsSync(file)) throw new Error(`${file} is missing. Make the quilts first.`)
  return JSON.parse(readFileSync(file, 'utf8'))
}
const signIn = async ({ backend, key }, { email, password }) => {
  const b = amplifyBackend(backend, key)
  await patiently(() => b.signIn(email, password))
  return b
}
/** Signs made-up people up and remembers how to sign them in again. */
const make = async (file, work) => {
  const [backend, key, site] = ['--backend', '--key', '--site'].map(arg)
  if (!backend || !key || !site) throw new Error('Needs --backend, --key and --site.')
  if (existsSync(file)) throw new Error(`${file} exists, so this was done before. Move that file away to do it again.`)
  const people = []
  const made = await work(async name => {
    const b = amplifyBackend(backend, key)
    const person = { name, email: `demo-${randomUUID()}@example.com`, password: randomUUID().slice(0, 18) }
    await patiently(() => b.signUp(name, person.email, person.password))
    people.push(person)
    return b
  })
  const all = { backend, key, site: site.replace(/\/$/, ''), people, ...made }
  mkdirSync('.secrets', { recursive: true })
  writeFileSync(file, JSON.stringify(all, null, 2), { mode: 0o600 })
  return all
}

if (has('--daily')) {
  const d = read(DEMO)
  const owner = await signIn(d, d.people[0])
  for (const [i, { id }] of d.open.entries()) console.log(`demo ${i + 1}: ${await freeUp(owner, id)} squares freed`)
  const browser = await chromium.launch({ executablePath: browserPath() })
  try {
    const page = await browser.newPage()
    await page.goto(`${d.site}/v/${d.viewToken}`)
    await page.getByRole('button', { name: 'Unfold it', exact: true }).click()
    await page.getByText('Drawn by').waitFor()
    console.log('finished quilt: opens')
  } finally { await browser.close() }
} else if (has('--film-done')) {
  const f = read(FILM)
  for (const person of f.people) await (await signIn(f, person)).eraseMyWork()
  unlinkSync(FILM)
  console.log('The filmed quilts are deleted.')
} else if (has('--film')) {
  const f = await make(FILM, makeFilm)
  const card = name => { const p = f.people.find(x => x.name === name); return `${name}: ${p.email}  ${p.password}` }
  console.log(`Sign-ins for filming, in two browser windows at ${f.site}/sign-in\n  ${card('Nell')}\n  ${card('Ben')}\nBen joins with ${f.site}/join/${f.inviteCode}`)
} else {
  const d = await make(DEMO, makeDemo)
  d.open.forEach((q, i) => console.log(`Demo ${i + 1}, with free squares beside finished ones: ${d.site}/join/${q.inviteCode}`))
  console.log(`Finished quilt: ${d.site}/v/${d.viewToken}`)
}

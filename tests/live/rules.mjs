// Reads the access rules of a running Slipstitch with plain data requests.
//
//   npm run test:live -- --backend <backend address> --key <publishable key>
//
// It signs up four made-up people at example.com and makes one small quilt. At
// the end it erases the quilt. The four sign-ins stay, with nothing on them.
import { randomUUID } from 'node:crypto'
import { createClient } from '@aws-amplifygen3/backend-client-js'
import { runnerImport } from 'vite'

const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1] }
const backend = arg('--backend'), key = arg('--key')
if (!backend || !key) throw new Error('Needs --backend and --key.')
const { module: { amplifyBackend, patiently } } = await runnerImport('./demo/make.ts')

let count = 0, wrong = 0
const is = (what, got, want) => {
  const same = JSON.stringify(got) === JSON.stringify(want)
  count++
  if (!same) wrong++
  console.log(same ? 'ok  ' : 'BAD ', what, same ? '' : `got ${JSON.stringify(got)}`)
}
const everyone = []
const person = async name => {
  const email = `probe-${randomUUID()}@example.com`, password = randomUUID()
  const app = amplifyBackend(backend, key)
  await patiently(() => app.signUp(name, email, password))
  const raw = createClient(backend, key)
  for (let tries = 0; (await raw.auth.signIn.email({ email, password })).error; tries++) {
    if (tries === 9) throw new Error('Signing in did not work.')
    await new Promise(done => setTimeout(done, 11_000))
  }
  everyone.push(app)
  return { app, raw }
}
try {
  const nell = await person('Nell'), omar = await person('Omar'), pip = await person('Pip'), stranger = await person('Stranger')
  const id = await nell.app.createQuilt({ title: 'Check', recipient: 'Nobody', message: '', cols: 2, rows: 2, name: 'Nell' })
  const { inviteCode } = await nell.app.quilt(id)
  await omar.app.join(inviteCode, 'Omar')
  await pip.app.join(inviteCode, 'Pip')
  const rows = async (who, table) => { const r = await who.raw.from(table).select('*').eq('quilt_id', id); return r.error ? r.error.code : r.data }
  const names = async who => (await rows(who, 'members')).map(m => m.name).sort()
  const many = async (table, ...who) => Promise.all(who.map(async w => (await rows(w, table)).length))

  is('the organizer is not told who only opened the invitation', await names(nell), ['Nell'])
  is('somebody without a square sees the organizer and themselves', await names(pip), ['Nell', 'Pip'])
  await omar.app.claim(id, 0)
  is('whoever takes a square is listed', await names(pip), ['Nell', 'Omar', 'Pip'])
  is('a stranger is given no names', await names(stranger), [])
  await omar.app.saveDrawing(id, 0, { ...(await omar.app.drawing(id, 0)), marks: [{ c: 1, w: 40, f: 0, p: [0, 500, 1000, 500] }] })
  await omar.app.finish(id, 0)
  is('a finished drawing goes to its maker only', await many('drawings', omar, nell, pip, stranger), [1, 0, 0, 0])
  is('no edges without a square beside it', await many('seams', nell, pip, stranger), [0, 0, 0])
  await pip.app.claim(id, 1)
  is('one edge for the square beside it, none for the organizer', await many('seams', pip, nell), [1, 0])
  is('a stranger is given no squares', await many('squares', stranger), [0])

  const signedOut = createClient(backend, key)
  for (const table of ['quilts', 'members', 'squares', 'drawings', 'seams'])
    is(`signed out: ${table} refused`, (await signedOut.from(table).select('*')).error?.code, '42501')
  is('squares cannot be written directly', (await pip.raw.from('squares').update({ state: 'done' }).eq('quilt_id', id).select()).error?.code, '42501')
  is('members cannot be added directly', (await stranger.raw.from('members').insert({ quilt_id: id, user_id: 'x', name: 'x' })).error?.code, '42501')
} finally {
  for (const app of everyone) await app.eraseMyWork()
}
console.log(wrong ? `\n${wrong} of ${count} rule checks are wrong` : `\n${count} rule checks passed against ${backend}`)
process.exit(wrong ? 1 : 0)

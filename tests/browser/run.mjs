// The whole path in a real browser: two people, one quilt, and the person it is for.
//   npm run test:browser                               against a test build with the in-memory backend
//   npm run test:browser -- --url http://localhost:5173  against `aws amplifygen3 local run`
// --shots <folder> saves a picture of every step.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? null : process.argv[i + 1] }
const shots = arg('--shots')
if (shots) mkdirSync(shots, { recursive: true })

function browserPath() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM
  const cache = join(homedir(), 'Library/Caches/ms-playwright')
  const dirs = existsSync(cache) ? readdirSync(cache).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse() : []
  for (const d of dirs) for (const p of ['chrome-headless-shell-mac-arm64/chrome-headless-shell', 'chrome-headless-shell-linux64/chrome-headless-shell'])
    if (existsSync(join(cache, d, p))) return join(cache, d, p)
  return undefined
}

let server
let url = arg('--url')
if (!url) {
  await build({ mode: 'standin', logLevel: 'warn', build: { outDir: 'dist-test', emptyOutDir: true } })
  server = await preview({ logLevel: 'warn', build: { outDir: 'dist-test' }, preview: { port: 4179, strictPort: true, host: '127.0.0.1' } })
  url = 'http://127.0.0.1:4179'
}
const real = Boolean(arg('--url'))

const browser = await chromium.launch({ executablePath: browserPath() })
const faults = []
let passed = 0
const step = async (name, work) => { await work(); passed++; console.log(`ok   ${name}`) }

const open = async (options = {}, within) => {
  const context = within ?? await browser.newContext({ viewport: { width: 1280, height: 860 }, acceptDownloads: true, ...options })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) faults.push(m.text()) })
  page.on('pageerror', e => faults.push(String(e)))
  return page
}
const shot = async (page, name) => { if (shots) { await page.waitForTimeout(250); await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true }) } }
const drag = async (page, points) => {
  await page.locator('.canvas').scrollIntoViewIfNeeded()
  const box = await page.locator('.canvas').boundingBox()
  const to = ([x, y]) => [box.x + ((x + 150) / 1300) * box.width, box.y + ((y + 150) / 1300) * box.height]
  await page.mouse.move(...to(points[0]))
  await page.mouse.down()
  for (const p of points.slice(1)) await page.mouse.move(...to(p), { steps: 6 })
  await page.mouse.up()
}
const signUp = async (page, name, email = `${name.toLowerCase()}-${randomUUID().slice(0, 8)}@example.com`) => {
  await page.getByLabel('Your name, as the others know you').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(randomUUID())
  await button(page, 'Create account').click()
}
/** A second person. The stand-in keeps its data in one browser, so there they share it and only the page is new. */
const another = async page => {
  if (real) return open()
  const other = await open({}, page.context())
  await other.goto(`${url}/account`)
  await button(other, 'Sign out').click()
  await other.getByRole('link', { name: 'Sign in' }).waitFor()
  return other
}
const button = (page, name) => page.getByRole('button', { name, exact: true })
const noSidewaysScroll = async (page, name) =>
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} scrolls sideways at ${page.viewportSize().width}px`)

try {
  await step('the start page shows the example quilt and fits phones, tablets and desktops', async () => {
    for (const width of [360, 768, 1280]) {
      const page = await open({ viewport: { width, height: 800 } })
      for (const path of ['/', '/example', '/device', '/privacy', '/terms', '/sign-in', '/no-such-page']) {
        await page.goto(url + path)
        await page.getByRole('heading', { level: 1 }).waitFor()
        await noSidewaysScroll(page, path)
        if (path === '/') { await page.locator('.turned').first().waitFor(); await page.waitForTimeout(1600) }
        await shot(page, `${width}${path === '/' ? '-home' : path.replace('/', '-')}`)
      }
      await page.context().close()
    }
  })

  await step('one device: four people draw, each sees only edges, and the quilt unfolds and saves', async () => {
    const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true })
    await page.goto(`${url}/device`)
    await page.getByLabel('Who is it for?').fill('Rosa')
    await button(page, 'Start').click()
    for (const [i, name] of ['Ana', 'Ben', 'Cy', 'Dee'].entries()) {
      await page.getByLabel('Your name').fill(name)
      await button(page, 'I have it, show me my square').click()
      assert.equal(await page.locator('[data-seam]').count(), [0, 1, 1, 2][i])
      assert.ok(await button(page, 'Fold it and pass it on').isDisabled(), 'an empty square cannot be passed on')
      if (i === 1) assert.equal(await page.locator('[data-thread="loose"]').count(), 1)
      await button(page, ['Tomato', 'Leaf', 'Plum', 'Marigold'][i]).click()
      await drag(page, [[0, 500], [500, 420], [1000, 500]])
      await drag(page, [[500, 0], [450, 500], [500, 1000]])
      if (i === 1) {
        assert.equal(await page.locator('[data-thread="caught"]').count(), 1)
        await shot(page, '390-draw')
        await page.reload()
        await page.getByLabel('Your name').fill(name)
        await button(page, 'I have it, show me my square').click()
        assert.equal(await page.locator('[data-thread="caught"]').count(), 1, 'a closed tab loses nothing')
        await button(page, 'Shapes').click()
        await button(page, 'Heart').click()
        await drag(page, [[250, 250]])
        await shot(page, '390-shapes')
        await button(page, 'Cloth').click()
        await button(page, 'Rose').click()
        await button(page, 'Gingham').click()
        await shot(page, '390-cloth')
      }
      await noSidewaysScroll(page, 'drawing')
      await button(page, 'Fold it and pass it on').click()
    }
    await button(page, 'Unfold the quilt').click()
    await button(page, 'Unfold it').click()
    await page.waitForTimeout(1500)
    await shot(page, '390-unfolded')
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Save as a picture').click()])
    const bytes = readFileSync(await file.path())
    assert.equal(bytes.subarray(1, 4).toString(), 'PNG')
    assert.ok(bytes.length > 50_000, 'the picture has something on it')
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1720, 1910])
    if (shots) await file.saveAs(join(shots, 'saved-picture.png'))
    await page.context().close()
  })

  await step('the keyboard alone can draw, place a shape and undo', async () => {
    const page = await open()
    await page.goto(`${url}/device`)
    await page.getByLabel('Who is it for?').fill('Rosa')
    await page.keyboard.press('Enter')
    await page.getByLabel('Your name').fill('Kay')
    await page.keyboard.press('Enter')
    const canvas = page.getByRole('application')
    await canvas.focus()
    const lines = () => page.locator('.canvas g[clip-path="url(#square)"] path[d*="M"]').count()
    await page.keyboard.press('Space')
    for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Space')
    assert.equal(await lines(), 1)
    await button(page, 'Shapes').press('Enter')
    await canvas.focus()
    await page.keyboard.press('Enter')
    assert.equal(await lines(), 2)
    await page.keyboard.press('ControlOrMeta+z')
    assert.equal(await lines(), 1)
    await shot(page, '1280-keyboard')
    await page.context().close()
  })

  await step('a second finger is not a drawing: a pinch leaves nothing on the cloth', async () => {
    const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true })
    await page.goto(`${url}/device`)
    await page.getByLabel('Who is it for?').fill('Rosa')
    await button(page, 'Start').click()
    await page.getByLabel('Your name').fill('Ana')
    await button(page, 'I have it, show me my square').click()
    await page.locator('.canvas').scrollIntoViewIfNeeded()
    const box = await page.locator('.canvas').boundingBox()
    const at = (x, y, id) => ({ x: box.x + box.width * x, y: box.y + box.height * y, id })
    const hands = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) => hands.send('Input.dispatchTouchEvent', { type, touchPoints })
    const lines = () => page.locator('.canvas g[clip-path="url(#square)"] path[d*="M"]').count()

    await touch('touchStart', at(0.4, 0.4, 1))
    await touch('touchMove', at(0.42, 0.42, 1))
    await touch('touchStart', at(0.42, 0.42, 1), at(0.6, 0.6, 2))
    for (let i = 1; i < 6; i++) await touch('touchMove', at(0.42 - i * 0.02, 0.42, 1), at(0.6 + i * 0.02, 0.6, 2))
    await touch('touchEnd')
    assert.equal(await lines(), 0)
    assert.ok(await button(page, 'Undo').isDisabled())

    await touch('touchStart', at(0.3, 0.5, 3))
    for (let i = 1; i < 6; i++) await touch('touchMove', at(0.3 + i * 0.05, 0.5 + (i % 2) * 0.05, 3))
    await touch('touchEnd')
    assert.equal(await lines(), 1, 'one finger still draws')
    await page.context().close()
  })

  await step('an invitation that does not open shows one message and no sign-up form', async () => {
    const page = await open()
    if (real) await page.route(/\/rest\//, route => route.abort())
    await page.goto(`${url}/join/${'0'.repeat(24)}`)
    await page.getByRole('heading', { name: 'This invitation did not open' }).waitFor()
    assert.equal(await page.getByRole('alert').count(), 1)
    assert.equal(await page.locator('form').count(), 0)
    assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1)
    await shot(page, '1280-no-invite')
    await page.context().close()
  })

  await step('a strip appears while the neighbour is still drawing, and both see the quilt turn over', async () => {
    const ana = await open()
    await ana.goto(`${url}/new`)
    await signUp(ana, 'Ana')
    await ana.getByLabel(/^Who is it for/).fill('Rosa')
    await ana.getByLabel(/^Name of the quilt/).fill('At the same time')
    await ana.getByText('4 squares').click()
    await button(ana, 'Make the quilt').click()
    const invite = await ana.getByLabel(/^Invitation link/).inputValue()
    const ben = await another(ana)
    await ben.goto(invite)
    await signUp(ben, 'Ben')
    await button(ben, 'Join the quilt').click()
    await button(ben, 'Row 1, square 2: take this square').click()
    await ben.getByRole('heading', { name: 'Your square' }).waitFor()
    await drag(ben, [[500, 200], [700, 500], [600, 800]])
    assert.equal(await ben.locator('[data-seam]').count(), 0)

    await button(ana, 'Row 1, square 1: take this square').click()
    await ana.getByRole('heading', { name: 'Your square' }).waitFor()
    await drag(ana, [[200, 700], [600, 300], [1000, 420]])
    await button(ana, 'Finish and fold it').click()
    await ana.getByText('1 of 4 squares done').waitFor()

    // Ben touches nothing.
    await ben.locator('[data-seam="w"]').waitFor({ state: 'attached' })
    await ben.locator('[data-thread="loose"]').waitFor()
    assert.equal(await ben.locator('.canvas g[clip-path="url(#square)"] path[d*="M"]').count(), 1, 'the drawing in hand is left alone')
    await drag(ben, [[0, 420], [400, 600]])
    await ben.locator('[data-thread="caught"]').waitFor()
    await button(ben, 'Finish and fold it').click()
    await ben.getByText('2 of 4 squares done').waitFor()

    await ana.getByText('2 of 4 squares done').waitFor()
    await button(ana, 'Unfold the quilt').click()
    await button(ana, 'Unfold it now').click()
    for (const page of [ana, ben]) {
      await page.locator('.turn:not(.turned)').first().waitFor()
      await page.locator('.turned').first().waitFor()
      await page.getByText('Drawn by Ana, Ben.').waitFor()
    }
    await button(ana, 'Delete this quilt').click()
    await button(ana, 'Delete it for everyone').click()
    await ana.getByText('No quilts yet').waitFor()
    await ben.context().close()
    if (real) await ana.context().close()
  })

  await step('the account page shows the reference the privacy page asks for', async () => {
    const page = await open()
    await page.goto(`${url}/privacy`)
    const asked = await page.getByRole('listitem').filter({ hasText: 'account reference' }).innerText()
    assert.match(asked, /copy the account reference from your account page/)
    await page.goto(`${url}/account`)
    await button(page, 'Create an account').click()
    await signUp(page, 'Kay')
    await page.getByText('account reference').waitFor()
    assert.match(await page.locator('.reference').innerText(), /^[A-Za-z0-9]{8}$/)
    await shot(page, '1280-account')
    await page.context().close()
  })

  await step('two accounts and a recipient: invite, draw blind, fail to peek, unfold, view the link', async () => {
    const page = await open()
    const tag = randomUUID().slice(0, 8)
    const password = randomUUID()
    const signUp = async name => {
      await page.getByLabel('Your name, as the others know you').fill(name)
      await page.getByLabel('Email').fill(`${name.toLowerCase()}-${tag}@example.com`)
      await page.getByLabel('Password').fill(password)
      await button(page, 'Create account').click()
    }
    const signOut = async () => {
      await page.getByRole('link', { name: 'Account' }).click()
      await button(page, 'Sign out').click()
      await page.getByRole('link', { name: 'Sign in' }).waitFor()
    }
    const signIn = async name => {
      await page.getByRole('link', { name: 'Sign in' }).click()
      await page.getByLabel('Email').fill(`${name.toLowerCase()}-${tag}@example.com`)
      await page.getByLabel('Password').fill(password)
      await button(page, 'Sign in').click()
      await page.getByRole('heading', { name: 'Your quilts' }).waitFor()
    }

    await page.goto(`${url}/new`)
    await signUp('Ana')
    await page.getByRole('heading', { name: 'Start a quilt' }).waitFor()
    await shot(page, '1280-new')
    await page.getByLabel(/^Who is it for/).fill('Rosa')
    await page.getByLabel(/^Name of the quilt/).fill('Things Rosa will miss')
    await page.getByLabel(/^A note for the end/).fill('Come back and visit.')
    await page.getByText('4 squares').click()
    await button(page, 'Make the quilt').click()
    await page.getByRole('heading', { name: 'Things Rosa will miss' }).waitFor()
    const invite = await page.getByLabel(/^Invitation link/).inputValue()
    await button(page, 'Row 1, square 1: take this square').click()
    await page.getByRole('heading', { name: 'Your square' }).waitFor()
    await drag(page, [[200, 700], [600, 300], [1000, 420]])
    await page.getByText('Saved', { exact: true }).waitFor()
    await button(page, 'Finish and fold it').click()
    await page.getByText('1 of 4 squares done').waitFor()
    await signOut()

    await page.goto(invite)
    await page.getByRole('heading', { name: 'Ana saved you a square' }).waitFor()
    await shot(page, '1280-invite')
    await signUp('Ben')
    await button(page, 'Join the quilt').click()
    await page.getByRole('heading', { name: 'Things Rosa will miss' }).waitFor()
    await button(page, 'Try to peek').click()
    await page.getByText('You asked for all 4 squares. You were handed none.').waitFor()
    await page.getByText(/^GET \/rest\/drawings\?select=idx,art&quilt_id=eq\./).waitFor()
    await page.getByText('What came back (200, 0 rows)').waitFor()
    await shot(page, '1280-board')
    await page.setViewportSize({ width: 390, height: 844 })
    await noSidewaysScroll(page, 'the board')
    await shot(page, '390-board')
    await page.setViewportSize({ width: 1280, height: 860 })
    await button(page, 'Row 1, square 2: take this square').click()
    await page.locator('[data-thread="loose"]').waitFor()
    await drag(page, [[0, 420], [400, 600], [900, 300]])
    await page.locator('[data-thread="caught"]').waitFor()
    await shot(page, '1280-draw')
    await button(page, 'Finish and fold it').click()
    await page.getByText('2 of 4 squares done').waitFor()
    await button(page, 'Try to peek').click()
    await page.getByText('You were handed one: your own.').waitFor()
    await page.getByText('What came back (200, 1 row)').waitFor()
    await shot(page, '1280-peek')
    assert.equal(await button(page, 'Unfold the quilt').count(), 0, 'only the organizer can unfold')
    await signOut()

    await signIn('Ana')
    await shot(page, '1280-quilts')
    await page.getByRole('link', { name: /Things Rosa will miss/ }).click()
    await button(page, 'Unfold the quilt').click()
    await page.getByRole('heading', { name: '2 squares are not finished' }).waitFor()
    await shot(page, '1280-ask')
    await button(page, 'Unfold it now').click()
    await page.getByText('Drawn by Ana, Ben.').waitFor()
    await page.waitForTimeout(1500)
    await shot(page, '1280-finished')
    const link = await page.getByLabel(/^Link for Rosa/).inputValue()
    await signOut()

    await page.goto(link)
    await page.getByRole('heading', { name: 'For Rosa' }).waitFor()
    await button(page, 'Unfold it').click()
    await page.getByText('Come back and visit.').waitFor()
    assert.equal(await page.locator('.turn-front path').count() >= 2, true)
    await page.goto(invite)
    await page.getByText('It has been unfolded already').waitFor()

    // Leave nothing behind.
    await signIn('Ana')
    await page.getByRole('link', { name: 'Account' }).click()
    await button(page, 'Erase my drawings and quilts').click()
    await button(page, 'Erase it all').click()
    await page.getByText('Your quilts and drawings are gone.').waitFor()
    await page.goto(link)
    await page.getByText('There is no quilt here.').waitFor()
    await page.context().close()
  })

  if (real) await step('when things go wrong: taken email, wrong password, a lost connection, a stranger, a forgotten password', async () => {
    const page = await open()
    const email = `kay-${randomUUID().slice(0, 8)}@example.com`
    const password = randomUUID()
    const signUp = async address => {
      await page.getByLabel('Your name, as the others know you').fill('Kay')
      await page.getByLabel('Email').fill(address)
      await page.getByLabel('Password').fill(password)
      await button(page, 'Create account').click()
    }
    const signOut = async () => {
      await page.goto(`${url}/account`)
      await button(page, 'Sign out').click()
      await page.getByRole('link', { name: 'Sign in' }).waitFor()
    }
    await page.goto(`${url}/new`)
    await signUp(email)
    await page.getByLabel(/^Who is it for/).fill('Rosa')
    await page.getByLabel(/^Name of the quilt/).fill('Lost and found')
    await page.getByText('4 squares').click()
    await button(page, 'Make the quilt').click()
    await button(page, 'Row 1, square 1: take this square').click()
    await page.getByRole('heading', { name: 'Your square' }).waitFor()
    const board = page.url().replace(/\/\d+$/, '')

    await page.context().setOffline(true)
    await drag(page, [[200, 700], [600, 300], [900, 420]])
    await page.getByText('Not saved yet. Trying again').waitFor()
    await shot(page, '1280-offline')
    await page.context().setOffline(false)
    await page.getByText('Saved', { exact: true }).waitFor()
    await page.reload()
    await page.locator('.canvas g[clip-path="url(#square)"] path[d*="M"]').first().waitFor({ state: 'attached' })
    await signOut()

    await page.goto(`${url}/quilts`)
    await signUp(email)
    await page.getByRole('alert').waitFor()
    await shot(page, '1280-taken')
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill('not the password')
    await button(page, 'Sign in').click()
    await page.getByRole('alert').waitFor()

    await page.goto(board)
    await signUp(`x-${email}`)
    await page.getByRole('heading', { name: 'This quilt did not open' }).waitFor()
    await shot(page, '1280-stranger')
    await page.goto(`${url}/quilts`)
    await page.getByText('No quilts yet').waitFor()
    await shot(page, '1280-empty')
    await signOut()

    if (!/^https?:\/\/localhost[:/]/.test(url)) {
      console.log('     (password email not checked: there is no mail catcher for this address)')
      await page.context().close()
      return
    }
    await page.goto(`${url}/sign-in`)
    await button(page, 'I forgot my password').click()
    await page.getByLabel('Email').fill(email)
    await button(page, 'Email me a link').click()
    await page.getByText('a link to choose a new password is on its way').waitFor()
    const mail = arg('--mail') ?? 'http://localhost:8025'
    let link
    for (let i = 0; i < 20 && !link; i++) {
      await page.waitForTimeout(500)
      const found = await (await fetch(`${mail}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()
      if (found.messages?.[0]) link = (await (await fetch(`${mail}/api/v1/message/${found.messages[0].ID}`)).json()).Text.match(/https?:\/\/[^\s)>]+/)?.[0]
    }
    assert.ok(link, 'the reset email arrived')
    await page.goto(link)
    const fresh = randomUUID()
    await page.getByLabel(/^New password/).fill(fresh)
    await button(page, 'Change password').click()
    await page.getByText('Your password is changed.').waitFor()
    await page.goto(board)
    await button(page, 'I have an account').click()
    await page.getByLabel('Email').fill(email)
    await page.getByLabel('Password').fill(fresh)
    await button(page, 'Sign in').click()
    await button(page, 'Delete this quilt').click()
    await button(page, 'Delete it for everyone').click()
    await page.getByText('No quilts yet').waitFor()
    await page.context().close()
  })

  const unexpected = faults.filter(f => !/ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(f))
  assert.deepEqual(unexpected, [], 'the browser console stays clean')
  console.log(`\n${passed} browser checks passed${real ? ` against ${url}` : ''}, no console errors`)
} finally {
  await browser.close()
  await server?.close()
}

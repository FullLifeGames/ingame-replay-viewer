// Emerald's sound in Showdown's battle room (#248), in Chromium and in Firefox, with the real module
// and the page around the frame of live-room-parent.ts: what the browser of the run gives, a browser
// that holds the sound until a press, and a Showdown page over plain http. It needs the dump and the
// module's outputs. A machine may have no sound output: the first test then says what the player
// sees there.
import { expect, type Page, test } from '@playwright/test'

import {
  CLICK_FOR_SOUND,
  focused,
  HTTP_LINE,
  note,
  openEmerald,
  play,
  report,
  startEmerald,
  startEmeraldParent,
  status,
  watchKeys,
} from './live-room-emerald-page.ts'
import { PLAIN_HOST, type RoomPage } from './live-room-parent.ts'
import { missingForModule } from './wasm-hook.ts'

test.skip(() => missingForModule().length > 0, 'no dump or build outputs')

test.describe.configure({ timeout: 180_000 })

test.use({
  launchOptions: async ({ browserName }, use) => {
    await use(
      browserName === 'firefox'
        ? { firefoxUserPrefs: { 'network.dns.localDomains': PLAIN_HOST } }
        : { args: [`--host-resolver-rules=MAP ${PLAIN_HOST} 127.0.0.1`] },
    )
  },
})

let showdown: Awaited<ReturnType<typeof startEmeraldParent>>

test.beforeAll(async () => {
  showdown = await startEmeraldParent()
})

test.afterAll(() => {
  showdown.close()
})

const WITHOUT = /^Emerald plays without sound/
/** What the button of a secure page says where the browser gives it no sound. */
const NO_SOUND_HERE = [
  'the page could not open its audio in time',
  'the page could not open its audio',
  'the audio did not start',
  'the audio worklet failed',
].map((reason) => `Emerald plays without sound: ${reason}.`)

const sound = ({ game }: RoomPage) => game.locator('#room-sound')
const state = async (room: RoomPage) => (await status(room))?.audio.state ?? 'none'

/** The game's sound goes into the ring and is no silence, at a point where the game plays music;
 * a context that runs takes it out again. */
async function heard(room: RoomPage): Promise<void> {
  const audio = async () => (await status(room))?.audio
  const before = await audio()
  expect(before?.silence).toBeUndefined()
  await expect.poll(async () => (await audio())?.written).toBeGreaterThan(before?.written ?? 0)
  await expect.poll(async () => (await audio())?.rms, { timeout: 60_000 }).toBeGreaterThan(0)
  if ((await audio())?.state !== 'running') return
  const read = (await audio())?.read ?? 0
  // The processor sends its counts back about once a second.
  await expect.poll(async () => (await audio())?.read, { timeout: 20_000 }).toBeGreaterThan(read)
}

/** The sentence over the game now, empty while there is none. */
async function sentence(room: RoomPage): Promise<string> {
  if (!(await note(room).isVisible())) return ''
  return (await note(room).locator('p').textContent()) ?? ''
}

/** The sentence is gone and stays gone. */
async function gone(room: RoomPage): Promise<void> {
  await expect(note(room)).toBeHidden()
  await room.page.waitForTimeout(1500)
  await expect(note(room)).toBeHidden()
}

test('starts the game whatever the browser does with its sound, and says what is missing', async ({
  page,
  browserName,
}) => {
  const room = await openEmerald(page, showdown.origin)
  const waited = await startEmerald(room)
  // Past the three seconds of the start and the two looks of the sentence.
  await page.waitForTimeout(5000)
  await play(room, 60)
  const before = { state: await state(room), said: await sentence(room) }
  const off = !(await sound(room).isEnabled())
  report(browserName, `start ${String(waited)} ms, sound ${before.state}, "${before.said}"`)
  if (off) {
    expect(NO_SOUND_HERE).toContain(await sound(room).getAttribute('title'))
  } else if (before.state === 'running') {
    expect(before.said).toBe('')
    await heard(room)
  } else {
    expect(before.said).toBe(CLICK_FOR_SOUND)
    await note(room).click()
    await gone(room)
    report(browserName, `after the click on the game the sound is ${await state(room)}`)
    await heard(room)
  }
  expect(room.faults).toEqual([])
})

/** A browser that holds the sound until a press that finds the sentence up. */
const HELD = `if (window !== window.top) {
  let through = false
  globalThis.irvResumed = 0
  globalThis.AudioContext = class extends AudioContext {
    constructor(options) {
      super(options)
      this.suspend().catch(() => undefined)
    }
    resume() {
      if (!through) return new Promise(() => undefined)
      globalThis.irvResumed += 1
      return super.resume()
    }
  }
  const press = () => {
    if (document.querySelector('#room-note')?.dataset.kind === 'sound') through = true
  }
  addEventListener('click', press, true)
  addEventListener('keydown', press, true)
}`

const resumed = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => (globalThis as unknown as { irvResumed: number }).irvResumed)

/** The game with its sound held, once the page says something of it; false for a browser that gives
 * no sound at all here, which has its own sentence and no press to wait for. */
async function held(page: Page, browserName: string) {
  await page.addInitScript(HELD)
  const room = await openEmerald(page, showdown.origin)
  await startEmerald(room)
  await expect(note(room)).toBeVisible({ timeout: 20_000 })
  const said = await sentence(room)
  if (said === CLICK_FOR_SOUND) return { room, held: true }
  report(browserName, `a held sound ends here in "${said}"`)
  expect(said).toMatch(WITHOUT)
  await expect(sound(room)).toBeDisabled()
  return { room, held: false }
}

test('asks for a click while the sound is held, and a click on the game ends the sentence', async ({
  page,
  browserName,
}) => {
  const { room, held: waits } = await held(page, browserName)
  // The game runs on under the sentence.
  await play(room, 60)
  if (!waits) return
  await note(room).click()
  await gone(room)
  expect(await resumed(room)).toBe(1)
  expect(await focused(room)).toBe('screen')
  expect(room.faults).toEqual([])
})

test('ends the sentence by a key, which reaches the game too', async ({ page, browserName }) => {
  const { room, held: waits } = await held(page, browserName)
  if (!waits) return
  const keys = await watchKeys(room)
  await page.keyboard.press('x')
  await gone(room)
  expect(await keys()).toEqual([['x', true]])
  expect(await resumed(room)).toBe(1)
  expect(room.faults).toEqual([])
})

test('plays without sound over plain http, says so once and keeps the button off', async ({
  page,
}) => {
  const room = await openEmerald(page, showdown.plain)
  await startEmerald(room)
  await expect(note(room).locator('p')).toHaveText(HTTP_LINE)
  await expect(note(room)).toBeVisible()
  await expect(sound(room)).toBeDisabled()
  await expect(sound(room)).toHaveAttribute('title', HTTP_LINE)
  const keys = await watchKeys(room)
  await page.keyboard.press('x')
  expect(await keys()).toEqual([['x', true]])
  await gone(room)
  await expect(sound(room)).toHaveAttribute('title', HTTP_LINE)
  await play(room, 60)
  expect(room.faults).toEqual([])
})

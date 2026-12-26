// Emerald's sound in Showdown's battle room (#248), in Chromium and in Firefox, with the real module
// and the page around the frame of live-room-parent.ts: audio that runs, audio that never opens,
// audio held until a press, and a Showdown page over plain http. The audio context and its worklet
// are the test's own, so the machine's sound output decides nothing (#260); the Emerald play spec
// hears the real worklet. It needs the dump and the module's outputs.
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

/** What a page says whose audio does not open before the game starts. */
const TOO_LATE = 'Emerald plays without sound: the page could not open its audio in time.'

const sound = ({ game }: RoomPage) => game.locator('#room-sound')

/** The game's sound goes into the ring and is no silence, at a point where the game plays music,
 * and the worklet takes it out again. */
async function heard(room: RoomPage): Promise<void> {
  const audio = async () => (await status(room))?.audio
  const before = await audio()
  expect(before?.silence).toBeUndefined()
  await expect.poll(async () => (await audio())?.written).toBeGreaterThan(before?.written ?? 0)
  await expect.poll(async () => (await audio())?.rms, { timeout: 60_000 }).toBeGreaterThan(0)
  const read = (await audio())?.read ?? 0
  await expect.poll(async () => (await audio())?.read, { timeout: 20_000 }).toBeGreaterThan(read)
}

/** The sentence is gone and stays gone. */
async function gone(room: RoomPage): Promise<void> {
  await expect(note(room)).toBeHidden()
  await room.page.waitForTimeout(1500)
  await expect(note(room)).toBeHidden()
}

/** The audio of the test in the browser's place: a context that runs, never opens or waits for a
 * press that finds the sentence up, and a worklet that counts what it takes. */
const testAudio = (kind: 'runs' | 'never opens' | 'held') => `if (window !== window.top) {
  const kind = ${JSON.stringify(kind)}
  let through = false
  globalThis.irvResumed = 0
  globalThis.AudioContext = class {
    state = kind === 'held' ? 'suspended' : 'running'
    sampleRate = 48000
    destination = {}
    audioWorklet = {
      addModule: () => (kind === 'never opens' ? new Promise(() => undefined) : Promise.resolve()),
    }
    resume() {
      if (kind === 'held') {
        if (!through) return new Promise(() => undefined)
        globalThis.irvResumed += 1
      }
      this.state = 'running'
      return Promise.resolve()
    }
    suspend() {
      this.state = 'suspended'
      return Promise.resolve()
    }
    close() {
      return Promise.resolve()
    }
  }
  globalThis.AudioWorkletNode = class {
    constructor(context) {
      this.context = context
      let read = 0
      const port = {
        onmessage: null,
        postMessage(samples) {
          if (!(samples instanceof Float32Array)) return
          read += samples.length
          const data = { skipped: 0, underruns: 0, overruns: 0, read, waiting: 0 }
          setTimeout(() => port.onmessage?.({ data }), 0)
        },
      }
      this.port = port
    }
    connect() {}
    disconnect() {}
  }
  const press = () => {
    if (document.querySelector('#room-note')?.dataset.kind === 'sound') through = true
  }
  addEventListener('click', press, true)
  addEventListener('keydown', press, true)
}`

/** The room's game, started with the audio of `kind`. */
async function withAudio(page: Page, kind: Parameters<typeof testAudio>[0]) {
  await page.addInitScript(testAudio(kind))
  const room = await openEmerald(page, showdown.origin)
  const waited = await startEmerald(room)
  return { room, waited }
}

test('plays its sound with no sentence where the audio runs', async ({ page, browserName }) => {
  const { room, waited } = await withAudio(page, 'runs')
  report(browserName, `start ${String(waited)} ms with audio that runs`)
  // Past the three seconds of the start and the two looks of the sentence.
  await page.waitForTimeout(5000)
  await expect(note(room)).toBeHidden()
  await expect(sound(room)).toBeEnabled()
  expect((await status(room))?.audio.state).toBe('running')
  await heard(room)
  expect(room.faults).toEqual([])
})

test('starts the game where the audio never opens, and says so', async ({ page }) => {
  const { room } = await withAudio(page, 'never opens')
  await expect(note(room).locator('p')).toHaveText(TOO_LATE, { timeout: 20_000 })
  await expect(sound(room)).toBeDisabled()
  await expect(sound(room)).toHaveAttribute('title', TOO_LATE)
  await play(room, 60)
  expect(room.faults).toEqual([])
})

const resumed = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => (globalThis as unknown as { irvResumed: number }).irvResumed)

/** The game with its sound held, once the page asks for a press. */
async function held(page: Page) {
  const { room } = await withAudio(page, 'held')
  await expect(note(room).locator('p')).toHaveText(CLICK_FOR_SOUND, { timeout: 20_000 })
  await expect(note(room)).toBeVisible()
  return room
}

test('asks for a click while the sound is held, and a click on the game ends the sentence', async ({
  page,
}) => {
  const room = await held(page)
  // The game runs on under the sentence.
  await play(room, 60)
  await note(room).click()
  await gone(room)
  expect(await resumed(room)).toBe(1)
  expect(await focused(room)).toBe('screen')
  expect(room.faults).toEqual([])
})

test('ends the sentence by a key, which reaches the game too', async ({ page }) => {
  const room = await held(page)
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

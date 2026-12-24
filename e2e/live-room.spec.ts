// Our live page in a frame over Showdown's scene (#247), in Chromium and in Firefox, without the
// dump: a page of another origin stands for Showdown's and speaks the add-on's part over the port,
// and a drawn picture stands for the game (live-room-page.ts). The battle runs in @pkmn/sim in the
// test process. With LIVE_ROOM_FRAMES set to a folder, the last test writes the frame's pictures.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { expect, test } from '@playwright/test'
import type { ViteDevServer } from 'vite'

import { startGen5Server } from '../scripts/gen5-serve.ts'
import { HEADER_SIZE } from '../src/gen5/nds-header.ts'
import { RELAY_KEYS } from '../src/live/relay.ts'
import { ROOM_BAR, ROOM_QUERY } from '../src/web/live/room-port.ts'
import { refusedLine, SENT_LINE } from '../src/web/gen5/live-words.ts'
import { NO_WEBGL, START_SOUND } from '../src/web/gen5/room-note.ts'
import { SAID, STATE_SAID } from '../src/web/practice/live-said.ts'
import { battleTo, GEN5, joinedNow } from './live-gen5-tabs.ts'
import {
  cutOff,
  fake,
  type FakeGame,
  hearBattle,
  loads,
  openRoom,
  pickFile,
  placeFrame,
  PLAIN_HOST,
  type RoomPage,
  rowsOf,
  say,
  startShowdownPage,
  values,
  words,
} from './live-room-page.ts'

const FRAMES = process.env.LIVE_ROOM_FRAMES

let gen5: ViteDevServer
let showdown: Awaited<ReturnType<typeof startShowdownPage>>
let room: RoomPage

test.describe.configure({ timeout: 120_000 })

// Each browser resolves the plain name in its own way.
test.use({
  launchOptions: async ({ browserName }, use) => {
    await use(
      browserName === 'firefox'
        ? { firefoxUserPrefs: { 'network.dns.localDomains': PLAIN_HOST } }
        : { args: [`--host-resolver-rules=MAP ${PLAIN_HOST} 127.0.0.1`] },
    )
  },
})

test.beforeAll(async () => {
  gen5 = await startGen5Server()
  showdown = await startShowdownPage()
})

test.afterAll(async () => {
  showdown.close()
  await gen5.close()
})

/** The game started in the room: the file is picked and the battle stands at turn 1. */
async function startGame(opened: RoomPage): Promise<void> {
  await pickFile(opened)
  await hearBattle(opened.page, battleTo(1).messages)
  await expect(opened.game.locator('#game canvas')).toBeVisible({ timeout: 30_000 })
}

test('asks for the game file, joins without a press and starts the game', async ({ page }) => {
  room = await openRoom(page, showdown.origin)
  const { game } = room
  await expect(game.locator('#room-pick p').first()).toHaveText(
    'To play this battle here, pick your Black 2 (USA) game file, which never leaves this browser.',
  )
  await expect(game.locator('#room-pick #status')).toHaveText(
    'Waiting for your battle to reach turn 1.',
  )
  // Nothing leaves the Showdown tab before the file is there (ADR 0011).
  expect(await values(page)).toEqual({})

  await pickFile(room, Buffer.alloc(HEADER_SIZE))
  const refusal = game.locator('#room-pick #status')
  await expect(refusal).not.toHaveText('Waiting for your battle to reach turn 1.')
  const sentence = (await refusal.textContent()) ?? ''
  expect(sentence).not.toBe('')
  // It stays over the page's looks at the game.
  await page.waitForTimeout(1200)
  await expect(refusal).toHaveText(sentence)
  expect(await values(page)).toEqual({})

  await startGame(room)
  await expect(game.locator('#room-pick')).toBeHidden()
  await expect(game.locator('#room-lines #status')).toHaveText(
    'Your battle is ready. Starting Black 2.',
  )
  expect(await loads(page)).toBe(1)
  // The join carries the browser's time, not the game's clock.
  const wanted = (await values(page))[RELAY_KEYS.wanted] as { at: number }
  expect(Math.abs(wanted.at - Date.now())).toBeLessThan(120_000)
  expect(room.faults).toEqual([])
})

test('shows the bar and the game alone', async ({ page }) => {
  room = await openRoom(page, showdown.origin)
  await startGame(room)
  const { game } = room
  const bar = await game.locator('#room-bar').boundingBox()
  expect(bar?.height).toBe(ROOM_BAR)
  await expect(game.locator('#room-bar')).toContainText('Black 2')
  await expect(game.getByRole('button', { name: "Back to Showdown's view" })).toBeVisible()
  await expect(game.getByRole('link', { name: 'Licences' })).toHaveAttribute(
    'href',
    '/licences.html',
  )
  for (const id of ['live', 'licence-notice', 'dump', 'speed', 'beside', 'emulator-menu']) {
    await expect(game.locator(`#${id}`), id).toBeHidden()
  }
  // The frame has nothing to scroll to.
  expect(await cutOff(room, 'html')).toBe(0)
  expect(room.faults).toEqual([])
})

test("holds each of the live lines whole in the bar, the Showdown tab's first", async ({
  page,
}) => {
  room = await openRoom(page, showdown.origin)
  await startGame(room)
  const { game } = room
  const link = game.locator('#link')
  const write = (selector: string, text: string) =>
    game.locator(selector).evaluate((element, line) => {
      ;(element as unknown as { textContent: string }).textContent = line
    }, text)
  await write('#above-game p', SENT_LINE)
  await expect(game.locator('#above-game p')).toBeVisible()
  await expect(game.locator('#status')).toBeHidden()
  const { closed, gone, apart, noAnswer, lost, lapsed, noBattle, refusals } = SAID
  const lines = [closed, gone, apart, noAnswer, lost, lapsed, noBattle]
  for (const line of [...lines, ...Object.values(refusals), ...Object.values(STATE_SAID)]) {
    await write('#link', line)
    await expect(link).toBeVisible()
    await expect(game.locator('#above-game p')).toBeHidden()
    const seen = await rowsOf(room, '#link')
    expect(seen.rows, line).toBeGreaterThan(0)
    expect(seen.rows, line).toBeLessThanOrEqual(3)
    expect(seen.above, line).toBeLessThanOrEqual(0)
    expect(seen.below, line).toBeLessThanOrEqual(0)
    expect(seen.inBar, line).toBe(true)
  }
})

/** The frame before the lead, and after it at three heights of the window. */
const PLACES = [
  { height: 900, begun: false, layout: 'Left/Right' },
  { height: 900, begun: true, layout: 'Top/Bottom' },
  { height: 700, begun: true, layout: 'Top/Bottom' },
  { height: 500, begun: true, layout: 'Left/Right' },
] as const

test('shows both screens whole at every size, and changes their layout in play', async ({
  page,
}) => {
  room = await openRoom(page, showdown.origin)
  await startGame(room)
  const canvas = room.game.locator('#game canvas')
  const told: string[] = []
  for (const { height, begun, layout } of PLACES) {
    const frame = await placeFrame(page, height, begun)
    const name = `${String(height)}, ${begun ? 'after' : 'before'} the lead`
    if (told.at(-1) !== layout) told.push(layout)
    await expect
      .poll(async () => (await fake(room)).sets, { message: name })
      .toEqual(told.map((value) => ['melonds_screen_layout', value]))
    const ratio = layout === 'Left/Right' ? 512 / 192 : 256 / 384
    await expect
      .poll(
        async () => {
          const box = await canvas.boundingBox()
          return Math.abs((box?.width ?? 0) / (box?.height ?? 1) - ratio)
        },
        { message: name },
      )
      .toBeLessThan(0.02)
    const box = await canvas.boundingBox()
    if (box === null) throw new Error('no canvas')
    const area = { width: frame.width, height: frame.height - ROOM_BAR }
    expect(box.x, name).toBeGreaterThanOrEqual(frame.left)
    expect(box.y, name).toBeGreaterThanOrEqual(frame.top + ROOM_BAR)
    expect(box.x + box.width, name).toBeLessThanOrEqual(frame.left + frame.width)
    expect(box.y + box.height, name).toBeLessThanOrEqual(frame.top + frame.height)
    // As large as the area takes them, but for the cut to whole pixels.
    const largest = Math.max(box.width / area.width, box.height / area.height)
    expect(largest, name).toBeGreaterThan(0.99)
  }
  expect(await loads(page)).toBe(1)
  expect(room.faults).toEqual([])
})

test("goes back to Showdown's view and stays silent until it shows again", async ({ page }) => {
  room = await openRoom(page, showdown.origin)
  await startGame(room)
  await room.game.getByRole('button', { name: "Back to Showdown's view" }).click()
  await expect.poll(() => words(page)).toEqual(['back'])
  const gain = async () => (await fake(room)).gain
  await say(page, 'hidden')
  await expect.poll(gain).toBe(0)
  await say(page, 'shown')
  await expect.poll(gain).toBe(0.5)
  expect(room.faults).toEqual([])
})

const focused = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => {
    const { document } = globalThis as unknown as {
      document: { activeElement: { id: string } | null; hasFocus(): boolean }
    }
    return document.hasFocus() ? document.activeElement?.id : undefined
  })

test('takes the keys when the add-on says so, and leaves the chat its own', async ({ page }) => {
  room = await openRoom(page, showdown.origin)
  await pickFile(room)
  const chat = page.locator('#chat')
  await chat.click()
  await hearBattle(page, battleTo(1).messages)
  await expect(room.game.locator('#game canvas')).toBeVisible({ timeout: 30_000 })
  await page.keyboard.type('hi x')
  await expect(chat).toHaveValue('hi x')
  await say(page, 'shown')
  expect(await focused(room)).toBeUndefined()

  // The add-on focuses its frame, then says the word.
  await page.locator('iframe').focus()
  await say(page, 'focus')
  await expect.poll(() => focused(room)).toBe('game')
  await page.keyboard.type('x')
  await expect(chat).toHaveValue('hi x')
  expect(room.faults).toEqual([])
})

test('asks for a click while the browser holds the sound', async ({ page }) => {
  room = await openRoom(page, showdown.origin, { held: true })
  await startGame(room)
  const note = room.game.locator('#room-note')
  await expect(note).toHaveText(START_SOUND)
  await note.click()
  await expect(note).toBeHidden()
  expect((await fake(room)).resumed).toBe(1)
  await page.waitForTimeout(1200)
  await expect(note).toBeHidden()
  expect(await focused(room)).toBe('game')
})

/** Opens the room with a game that gives up, up to its sentence. */
async function sentenceOf(opened: RoomPage, messages: readonly string[]) {
  await pickFile(opened)
  await hearBattle(opened.page, messages)
  return opened.game.locator('#room-note p')
}

test('names WebGL when the browser has none', async ({ page }) => {
  const options: FakeGame = { fails: true }
  room = await openRoom(page, showdown.origin, options)
  const sentence = await sentenceOf(room, battleTo(1).messages)
  await expect(sentence).toHaveText(NO_WEBGL, { timeout: 30_000 })
  await expect(room.game.locator('#status')).toBeHidden()
})

test("shows a stop's whole sentence in the game's place", async ({ page }) => {
  room = await openRoom(page, showdown.origin)
  const sentence = await sentenceOf(room, joinedNow(battleTo(3).game))
  await expect(sentence).toHaveText(refusedLine({ kind: 'turn', turn: 3 }))
  await expect(room.game.locator('#above-game')).toBeHidden()
})

test('fills the display from the bar, and goes back', async ({ page }) => {
  room = await openRoom(page, showdown.origin)
  await startGame(room)
  const { game } = room
  const isFull = () =>
    game.locator('html').evaluate(() => {
      const { document } = globalThis as unknown as { document: { fullscreenElement: unknown } }
      return document.fullscreenElement !== null
    })
  await game.getByRole('button', { name: 'Full screen', exact: true }).click()
  await expect.poll(isFull).toBe(true)
  await expect(game.locator('#room-bar')).toBeVisible()
  await game.getByRole('button', { name: 'Leave full screen' }).click()
  await expect.poll(isFull).toBe(false)
  expect(room.faults).toEqual([])
})

// Scene: the try-out over plain http. The frame is no secure context, whatever serves it.
test('plays under a page over plain http', async ({ page }) => {
  room = await openRoom(page, showdown.plain)
  const secure = await room.game
    .locator('html')
    .evaluate(() => (globalThis as unknown as { isSecureContext: boolean }).isSecureContext)
  expect(secure).toBe(false)
  await startGame(room)
  await expect(room.game.locator('#room-lines #status')).toHaveText(
    'Your battle is ready. Starting Black 2.',
  )
  await page.waitForTimeout(1200)
  await expect(room.game.locator('#room-note')).toBeHidden()
  expect(room.faults).toEqual([])
})

test('leaves the live page in a tab of its own as it is', async ({ page }) => {
  await page.goto(`${GEN5}/?live=1&${ROOM_QUERY}`)
  await expect(page.locator('#link')).toHaveText(SAID.noAddon, { timeout: 60_000 })
  await expect(page.locator('#licence-notice')).toBeVisible()
  await expect(page.locator('#room-bar')).toBeHidden()
  await expect(page.locator('#room-pick')).toBeHidden()
  await expect(page.locator('#live #link')).toHaveCount(1)
})

// Last, for the eye: the frame at the window's three heights, before the lead and before the file.
test('writes the pictures', async ({ page, browserName }) => {
  test.skip(FRAMES === undefined, 'LIVE_ROOM_FRAMES names no folder')
  const folder = FRAMES ?? ''
  mkdirSync(folder, { recursive: true })
  const shoot = (name: string) =>
    page.screenshot({ path: join(folder, `${browserName}-${name}.png`) })
  room = await openRoom(page, showdown.origin)
  await expect(room.game.locator('#status')).toHaveText('Waiting for your battle to reach turn 1.')
  await shoot('pick')
  await startGame(room)
  for (const { height, begun, layout } of PLACES) {
    await placeFrame(page, height, begun)
    await expect.poll(async () => (await fake(room)).sets.at(-1)?.[1]).toBe(layout)
    await shoot(`${String(height)}${begun ? '' : '-before-lead'}`)
  }
})

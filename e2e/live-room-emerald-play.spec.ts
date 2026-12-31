// Emerald's real module in Showdown's battle room (#248), in Chromium and in Firefox, with the page
// around the frame of live-room-parent.ts: the start by itself, the picture's place, the keys, the
// frame out of sight, and the file the browser keeps. It needs the dump and the module's outputs.
// The start's wait and the pace of a hidden frame are printed, not asserted.
import { expect, type Page, test } from '@playwright/test'

import { forgottenLine } from '../src/web/live/room-kept.ts'
import { WASM_FILES } from '../src/web/wasm/files.ts'
import {
  focused,
  hearEmerald,
  kept,
  nextBattle,
  note,
  openEmerald,
  pickDump,
  PICK_LINE,
  placeEmerald,
  play,
  report,
  running,
  showFrame,
  startEmerald,
  startEmeraldParent,
  status,
  watchKeys,
} from './live-room-emerald-page.ts'
import { frameWord, pressed, type RoomPage } from './live-room-parent.ts'
import { missingForModule } from './wasm-hook.ts'

test.skip(() => missingForModule().length > 0, 'no dump or build outputs')

test.describe.configure({ timeout: 240_000 })

let showdown: Awaited<ReturnType<typeof startEmeraldParent>>

test.beforeAll(async () => {
  showdown = await startEmeraldParent()
})

test.afterAll(() => {
  showdown.close()
})

/** The game's picture and the place for it, as the player sees them. */
async function picture({ game }: RoomPage) {
  const stage = await game.locator('#stage').boundingBox()
  const canvas = await game.locator('#screen').boundingBox()
  if (stage === null || canvas === null) throw new Error('no picture')
  return { stage, canvas }
}

/** The picture is the largest whole multiple of the game's 240x160 that fits, centred. */
async function expectWhole(room: RoomPage): Promise<number> {
  const { stage, canvas } = await picture(room)
  const times = Math.floor(Math.min(stage.width / 240, stage.height / 160))
  expect(times).toBeGreaterThanOrEqual(2)
  expect([canvas.width, canvas.height]).toEqual([240 * times, 160 * times])
  expect(Math.abs(canvas.x - stage.x - (stage.width - canvas.width) / 2)).toBeLessThanOrEqual(1)
  expect(Math.abs(canvas.y - stage.y - (stage.height - canvas.height) / 2)).toBeLessThanOrEqual(1)
  return times
}

test('starts by itself after the pick and after a kept file', async ({ page, browserName }) => {
  const room = await openEmerald(page, showdown.origin)
  const picked = await startEmerald(room)
  report(browserName, `from the pick to the first frame: ${String(picked)} ms`)
  await kept(room)
  await nextBattle(room)
  const heard = Date.now()
  await hearEmerald(room)
  const again = await running(room, heard)
  report(browserName, `from the battle to the first frame, file kept: ${String(again)} ms`)
  await play(room, 120)
  expect(room.faults).toEqual([])
})

/** A frame of the page while the game's place names a turn: the note, and the status line as it
 * shows, empty where it is hidden. */
type OnTheWay = [string, string]

interface WayScope {
  irvWay: OnTheWay[]
  document: { getElementById(id: string): WayElement }
  requestAnimationFrame(callback: () => void): void
}
interface WayElement {
  readonly textContent: string
  readonly dataset: { readonly kind?: string }
  getClientRects(): { length: number }
}

/** Lists each frame from now on in which the note names a turn; the returned call reads the list. */
async function watchWay({ game }: RoomPage): Promise<() => Promise<OnTheWay[]>> {
  const html = game.locator('html')
  await html.evaluate(() => {
    const scope = globalThis as unknown as WayScope
    scope.irvWay = []
    const look = () => {
      const note = scope.document.getElementById('room-note')
      const status = scope.document.getElementById('status')
      if (note.dataset.kind === 'going') {
        const shows = status.getClientRects().length > 0
        scope.irvWay.push([note.textContent.trim(), shows ? status.textContent : ''])
      }
      scope.requestAnimationFrame(look)
    }
    look()
  })
  return () => html.evaluate(() => (globalThis as unknown as WayScope).irvWay)
}

/** Lets the page look at its game at least each 20 ms, with a sound that counts as playing. The page
 * looks twice a second, and on a machine with nothing else to do Emerald can reach the turn between
 * two looks. A sound that the browser holds puts a call to click in the turn's place. */
const lookClosely = (page: Page) =>
  page.addInitScript(() => {
    const scope = globalThis as unknown as {
      setInterval(run: () => void, ms?: number): unknown
      BaseAudioContext: { prototype: object }
    }
    const every = scope.setInterval.bind(scope)
    scope.setInterval = (run, ms = 0) => every(run, Math.min(ms, 20))
    Object.defineProperty(scope.BaseAudioContext.prototype, 'state', { get: () => 'running' })
  })

// Scene: the player reloaded Showdown in turn 5 (#260).
test('says in the bar that Emerald catches up while the game goes to the turn', async ({
  page,
}) => {
  await lookClosely(page)
  const room = await openEmerald(page, showdown.origin)
  await pickDump(room)
  const way = await watchWay(room)
  await hearEmerald(room, 5)
  await running(room)
  await expect
    .poll(way, { timeout: 120_000 })
    .toContainEqual([
      'Going to turn 5',
      "Emerald is catching up. Pick on Showdown's buttons meanwhile.",
    ])
  // At the turn: the line of the game, or of the menu that opens there.
  const arrived = /^(Emerald plays your battle\.|Pick (your next Pokémon )?in the game\.)$/
  await expect(room.game.locator('#status')).toHaveText(arrived, {
    timeout: 120_000,
  })
  await expect(note(room)).toBeHidden()
  expect(room.faults).toEqual([])
})

test('shows the picture at twice its size in the frame, and larger in full screen', async ({
  page,
}) => {
  const room = await openEmerald(page, showdown.origin)
  await startEmerald(room)
  const frame = await placeEmerald(page)
  // The stand-in's frame has no border, so below the bar twice still fits.
  expect([frame.width, frame.height]).toEqual([640, 367])
  await expect.poll(async () => (await picture(room)).canvas.width).toBe(480)
  const { canvas } = await picture(room)
  expect(canvas).toEqual({ x: frame.left + 80, y: frame.top + 45, width: 480, height: 320 })

  await room.game.getByRole('button', { name: 'Full screen', exact: true }).click()
  await expect.poll(async () => (await picture(room)).canvas.width).toBeGreaterThan(480)
  // The page fits the picture at its next look.
  await page.waitForTimeout(800)
  expect(await expectWhole(room)).toBeGreaterThan(2)
  await room.game.getByRole('button', { name: 'Leave full screen' }).click()
  await expect.poll(async () => (await picture(room)).canvas.width).toBe(480)
  expect(room.faults).toEqual([])
})

test('gives the keys to the game, and leaves the chat, the panel and the buttons theirs', async ({
  page,
}) => {
  const room = await openEmerald(page, showdown.origin)
  const { game } = room
  await startEmerald(room)
  await expect.poll(() => focused(room), { timeout: 5000 }).toBe('screen')
  const keys = await watchKeys(room)
  const gameKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'x']
  for (const key of gameKeys) await page.keyboard.press(key)
  expect(await keys()).toEqual(gameKeys.map((key) => [key, true]))

  const chat = page.locator('#chat')
  await chat.click()
  for (const key of ['ArrowLeft', 'x']) await page.keyboard.press(key)
  await expect(chat).toHaveValue('x')
  expect(await keys()).toEqual([])

  await kept(room)
  await game.locator('#room-name').click()
  await expect(game.locator('#room-kept')).toBeVisible()
  for (const key of ['ArrowDown', 'x']) await page.keyboard.press(key)
  expect(await keys()).toEqual([
    ['ArrowDown', false],
    ['x', false],
  ])
  await page.keyboard.press('Escape')
  await expect(game.locator('#room-kept')).toBeHidden()
  await expect.poll(() => focused(room)).toBe('screen')

  const sound = game.locator('#room-sound')
  // A browser with no way to play sound keeps the button off.
  if (await sound.isEnabled()) {
    await sound.focus()
    await page.keyboard.press('Enter')
    await expect(sound).toHaveAttribute('title', 'Turn the sound on')
    expect(await keys()).toEqual([['Enter', false]])
    await expect.poll(() => focused(room)).toBe('screen')
  } else await expect(sound).toHaveAttribute('title', /^Emerald plays without sound/)
  expect(room.faults).toEqual([])
})

test('leaves the keys in the chat when the player is there as the game starts', async ({
  page,
}) => {
  const room = await openEmerald(page, showdown.origin)
  await pickDump(room)
  const chat = page.locator('#chat')
  await chat.click()
  await hearEmerald(room)
  await running(room)
  // Longer than the page takes to look at its game.
  await page.waitForTimeout(1500)
  const keys = await watchKeys(room)
  await page.keyboard.type('hi x')
  await expect(chat).toHaveValue('hi x')
  expect(await keys()).toEqual([])
  expect(await focused(room)).toBeUndefined()
  expect(room.faults).toEqual([])
})

interface PictureScope {
  irvPicture?: string
  irvFrames?: number
  requestAnimationFrame(step: () => void): void
  document: { querySelector(selector: string): { toDataURL(): string } }
}

/** Keeps the canvas as it shows now in the frame, and counts the animation frames from now on. */
const markPicture = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => {
    const scope = globalThis as unknown as PictureScope
    scope.irvPicture = scope.document.querySelector('#screen').toDataURL()
    scope.irvFrames = 0
    const count = () => {
      scope.irvFrames = (scope.irvFrames ?? 0) + 1
      scope.requestAnimationFrame(count)
    }
    scope.requestAnimationFrame(count)
  })

/** Whether the canvas shows another picture than the kept one, and the animation frames so far. */
const sinceMark = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => {
    const scope = globalThis as unknown as PictureScope
    const now = scope.document.querySelector('#screen').toDataURL()
    return { moved: now !== scope.irvPicture, animationFrames: scope.irvFrames ?? 0 }
  })

test('goes on without sound while out of sight, and shows the newest picture when back', async ({
  page,
  browserName,
}) => {
  const room = await openEmerald(page, showdown.origin)
  await startEmerald(room)
  await play(room, 30)
  const state = async () => (await status(room))?.audio.state
  const heard = await state()
  await showFrame(page, false)
  await expect.poll(state).not.toBe('running')
  await markPicture(room)
  const before = await status(room)
  await page.waitForTimeout(8000)
  const after = await status(room)
  const hidden = await sinceMark(room)
  const played = (after?.frame ?? 0) - (before?.frame ?? 0)
  report(
    browserName,
    `out of sight: ${(played / 8).toFixed(1)} frames/s of the game, ` +
      `${(hidden.animationFrames / 8).toFixed(1)} animation frames/s`,
  )
  // Firefox draws one animation frame a second out of sight, so there this proves the timer.
  expect(played).toBeGreaterThan(240)
  expect(after?.failure).toBeUndefined()

  await showFrame(page, true)
  await expect.poll(async () => (await sinceMark(room)).moved).toBe(true)
  // A sound that played comes back.
  if (heard === 'running') await expect.poll(state).toBe('running')
  expect(room.faults).toEqual([])
})

test('forgets the file, and the next battle asks for it again', async ({ page }) => {
  const room = await openEmerald(page, showdown.origin)
  const { game } = room
  await startEmerald(room)
  await kept(room)
  await game.locator('#room-name').click()
  await game.getByRole('button', { name: 'Forget the game file' }).click()
  await expect(game.locator('#room-kept-line')).toHaveText(forgottenLine('Emerald'))
  await nextBattle(room)
  await expect(game.locator('#room-pick p').first()).toHaveText(PICK_LINE)
  await expect(game.locator('#room-pick')).toBeVisible()
  expect(room.faults).toEqual([])
})

test('closes the game after a failed build, and keeps the file', async ({ page, browserName }) => {
  const patch = `**/${WASM_FILES.patch}`
  await page.route(patch, (route) => route.abort())
  const room = await openEmerald(page, showdown.origin)
  const { game } = room
  await pickDump(room)
  await expect(note(room)).toHaveAttribute('data-kind', 'failed', { timeout: 60_000 })
  const sentence = (await note(room).locator('p').textContent()) ?? ''
  report(browserName, `the failed build's sentence: ${sentence}`)
  expect(sentence).not.toMatch(/\btab\b|Reload|Join my battle/)
  // The file passed its check, so the browser keeps it.
  await kept(room)
  // The stop brings a cleared frame back.
  await expect.poll(() => frameWord(page)).toBe('show')
  await game.getByRole('button', { name: 'Close the game' }).click()
  await expect.poll(() => pressed(page)).toEqual(['close'])

  await page.unroute(patch)
  await nextBattle(room)
  await hearEmerald(room)
  await running(room)
  expect(room.faults).toEqual([])
})

// What the specs of Emerald in Showdown's battle room share (#248): the page around the frame
// (live-room-parent.ts) with Emerald's live page from the dev server on the e2e port in it, a battle
// of @pkmn/sim at its first request for a move, and what the player finds in the frame. With the
// dump and the module's outputs the game is the real module: nothing draws in its place.
import { readFileSync } from 'node:fs'

import { expect, type Page } from '@playwright/test'

import { Gen9Game, setOf } from '../src/gen3/live-sim-testing.ts'
import { roomGame } from '../src/web/addon/room-game.ts'
import { ROOM_QUERY } from '../src/web/live/room-port.ts'
import type { PageStatus } from './live-emerald-keys.ts'
import {
  chooseFile,
  hearIn,
  openFramed,
  placeIn,
  type RoomPage,
  say,
  startParent,
} from './live-room-parent.ts'
import { DUMP } from './wasm-hook.ts'

export const FRAME_ORIGIN = 'http://localhost:5178'
const ROOM = 'battle-gen9ou-1'
export const PICK_LINE =
  'To play this battle here, pick your US Emerald game file, which stays in this browser.'

const found = roomGame(ROOM)
if (found === undefined) throw new Error(`no game for ${ROOM}`)
const { screens } = found

export const startEmeraldParent = () => startParent(`${FRAME_ORIGIN}/live/emerald/?${ROOM_QUERY}`)

export const openEmerald = (page: Page, origin: string): Promise<RoomPage> =>
  openFramed(page, { url: `${origin}/${ROOM}`, frame: FRAME_ORIGIN, screens })

export const placeEmerald = (page: Page, height = 900) =>
  placeIn(page, screens, { height, begun: true })

/** Alice's messages up to her request for a move in turn `turn`, as a Showdown tab that joined
 * early. */
function messages(turn = 1): string[] {
  const teams = {
    p1: [setOf('Mewtwo', ['Psystrike', 'Splash']), setOf('Snorlax', ['Splash'])],
    p2: [setOf('Snorlax', ['Splash']), setOf('Gengar', ['Splash'], 1)],
  }
  const game = new Gen9Game(teams, 'gen9ou')
  game.choose('team 1', 'team 1')
  for (let played = 1; played < turn; played += 1) game.choose('move 2', 'move 1')
  return ['|init|battle', ...game.messages.p1]
}

export const hearEmerald = ({ page }: RoomPage, turn?: number) => hearIn(page, ROOM, messages(turn))

/** Picks the dump at the prompt, under a name of ours. */
export const pickDump = (room: RoomPage) => chooseFile(room, 'dump.gba', readFileSync(DUMP))

interface Audio {
  state?: string
  /** Samples into the ring and out to the processor, left and right counted. */
  written: number
  read: number
  rms: number
  silence?: unknown
}
type Status = PageStatus & { audio: Audio }

/** The run's status by the page's test hook; none before the game starts. */
export const status = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => {
    const { irvEmeraldLive } = globalThis as unknown as {
      irvEmeraldLive?: { status(): unknown }
    }
    return irvEmeraldLive?.status() as Status | undefined
  })

export const frame = async (room: RoomPage) => (await status(room))?.frame ?? 0

/** Waits until the game has played `frames` more frames. */
export async function play(room: RoomPage, frames: number): Promise<void> {
  const until = (await frame(room)) + frames
  await expect
    .poll(() => frame(room), { timeout: 120_000, intervals: [100] })
    .toBeGreaterThanOrEqual(until)
}

/** The game runs, with no press in the frame since the battle came; the milliseconds it took. */
export async function running(room: RoomPage, since = Date.now()): Promise<number> {
  await expect.poll(() => frame(room), { timeout: 90_000, intervals: [100] }).toBeGreaterThan(0)
  await expect(room.game.locator('#room-pick')).toBeHidden()
  return Date.now() - since
}

/** The prompt's pick and the battle; the milliseconds from the pick to the first frame. */
export async function startEmerald(room: RoomPage): Promise<number> {
  await pickDump(room)
  const picked = Date.now()
  await hearEmerald(room)
  return running(room, picked)
}

/** The next battle: the page around the frame loads again, and its frame with it. */
export async function nextBattle({ page, game }: RoomPage): Promise<void> {
  await page.reload()
  await placeIn(page, screens, { height: 900, begun: false })
  await expect(game.locator('#room-back')).toBeEnabled({ timeout: 60_000 })
}

/** Out of sight and back, as the add-on does it: the frame hides, then the word. */
export async function showFrame(page: Page, shown: boolean): Promise<void> {
  await page.locator('iframe').evaluate(
    (element, visibility) => {
      ;(element as unknown as { style: { visibility: string } }).style.visibility = visibility
    },
    shown ? 'visible' : 'hidden',
  )
  await say(page, shown ? 'shown' : 'hidden')
}

/** The id of the element that has the keys in the frame; none while the frame has no keys. */
export const focused = ({ game }: RoomPage) =>
  game.locator('html').evaluate(() => {
    const { document } = globalThis as unknown as {
      document: { activeElement: { id: string } | null; hasFocus(): boolean }
    }
    return document.hasFocus() ? document.activeElement?.id : undefined
  })

/** A key that reached the frame, and whether the game took it: it stops the browser's own use. */
type Key = [string, boolean]

interface KeyScope {
  irvKeys: Key[]
  addEventListener(type: 'keydown', listener: (event: KeyboardKey) => void): void
}
interface KeyboardKey {
  readonly key: string
  readonly defaultPrevented: boolean
}

/** Lists the keys in the frame from now on; the returned call reads and empties the list. */
export async function watchKeys({ game }: RoomPage): Promise<() => Promise<Key[]>> {
  const html = game.locator('html')
  await html.evaluate(() => {
    const scope = globalThis as unknown as KeyScope
    scope.irvKeys = []
    // After the page's own listener, which was there first.
    scope.addEventListener('keydown', ({ key, defaultPrevented }) => {
      scope.irvKeys.push([key, defaultPrevented])
    })
  })
  return () => html.evaluate(() => (globalThis as unknown as KeyScope).irvKeys.splice(0))
}

/** Waits for the line under the game's name that says the browser kept the file. */
export async function kept({ game }: RoomPage): Promise<void> {
  await expect(game.locator('#room-name')).toBeEnabled({ timeout: 60_000 })
  await expect(game.locator('#room-kept-line')).toHaveText(
    'Emerald stays in this browser for the next battle.',
    { timeout: 30_000 },
  )
}

export const note = ({ game }: RoomPage) => game.locator('#room-note')

export const CLICK_FOR_SOUND = 'Click the game for its sound.'
export const HTTP_LINE =
  'Emerald plays without sound, because this Showdown page came over http. ' +
  'Open it over https to hear the game.'

export const report = (browserName: string, line: string) => {
  process.stdout.write(`live-room-emerald: ${browserName}: ${line}\n`)
}

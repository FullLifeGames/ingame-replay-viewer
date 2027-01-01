// A battle of the run in Showdown's battle room (#247), from the press of "Play in Black 2" to the
// first menu, and each menu after it: what the whole run holds, what one battle holds, the start with
// the file's prompt or without it, the sound at the first menu, and the wait for the next menu, in
// which Blue sends in a Pokémon when Showdown asks. scripts/gen5-room-scenes.ts plays the menus.
import type { Page } from '@playwright/test'
import type { PRNG } from '@pkmn/sim'

import { seen, type Seen } from '../e2e/live-room-seen.ts'
import type { SetSize } from '../e2e/live-room-windows.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { DOUBLES_FORMAT } from '../src/web/practice/live-names.ts'
import { livePage } from './gen5-live-page.ts'
import {
  checkParties,
  type GameCtx,
  type OpenMenu,
  waitMenu,
  within,
} from './gen5-live-practice-steps.ts'
import { pause } from './gen5-live-waits.ts'
import { hook } from './gen5-moment-follow.ts'
import { log } from './gen5-page.ts'
import { type Friend, friendIn } from './live-room-friend.ts'
import {
  asksForClick,
  asksForFile,
  checkBoxes,
  failedNote,
  refreshStore,
  type RoomGame,
  roomGame,
  waitFor,
} from './live-room-game.ts'
import { answering, checkFoesAt, type FoeTally, lookForWords } from './gen5-room-foes.ts'
import type { RoomOptions } from './gen5-room-options.ts'
import type * as RoomPicks from './gen5-room-picks.ts'
import { ranCore, type RoomReport } from './gen5-room-report.ts'
import type { RoomShots } from './gen5-room-shots.ts'
import { heardIn, noDevice, readSamples, settledSound, type SoundState } from './gen5-room-sound.ts'

const START_MS = 6 * 60_000
const FIRST_MENU_MS = 12 * 60_000
const TURN_MS = 10 * 60_000
const KEPT_MS = 5 * 60_000
/** The game at its normal pace before the run listens. */
const LISTEN_AFTER_MS = 3_000

/** What the whole run holds. */
export interface RoomRun {
  readonly options: RoomOptions
  readonly report: RoomReport
  readonly module: typeof RoomPicks
  readonly numbers: Bw2Numbers
  readonly prng: PRNG
  readonly red: Page
  readonly blue: Page
  readonly setSize: SetSize
  readonly shots: RoomShots
  /** How often a frame loaded our page so far. */
  readonly loads: () => number
  readonly deadline: number
  /** The page was built with our own core. */
  readonly ownCore: boolean
  /** The path of the game file, under a name of ours. */
  readonly dump: string
  /** What the run does in the page before it picks the game file (#273). */
  readonly atPrompt?: ((game: RoomGame) => Promise<void>) | undefined
  /** What the run saw of a Random Battle's foes; none in a battle with Team Preview. */
  readonly foes?: FoeTally | undefined
}

/** The browser's sound for the game, and the click that opened it. */
interface Sound extends SoundState {
  readonly by: string
  readonly deaf: boolean
}

/** What one battle holds. */
export interface RoomBattle {
  readonly run: RoomRun
  readonly room: string
  readonly game: RoomGame
  readonly ctx: GameCtx
  readonly friend: Friend
  /** Showdown's view and the count of loads before the press. */
  readonly before: { readonly view: Seen; readonly loads: number }
  readonly pressed: number
  readonly sound: Sound
  /** When Blue's last pick went out, which starts the turn. */
  readonly turn: { from: number }
}

export const seconds = (since: number) => `${((Date.now() - since) / 1000).toFixed(0)} s`

/** The time from the pick of the file until the page says that the browser keeps it. */
async function keptWrite({ report, module }: RoomRun, game: RoomGame): Promise<void> {
  const from = Date.now()
  try {
    await waitFor(
      'the word on the kept file',
      () => game.locator('#room-name').isEnabled(),
      KEPT_MS,
    )
    // textContent on purpose: the line's panel is closed here, and the check is of its words.
    const line = (await game.locator('#room-kept-line').textContent()) ?? ''
    report.check(
      'kept',
      line === module.ROOM_SAID.kept,
      `${seconds(from)} for the write; "${line}"`,
    )
  } catch (error) {
    report.check('kept', false, String(error))
  }
}

/** Hands the prompt the game file; the write to the browser's store goes on beside the start. */
async function pickFile(run: RoomRun, game: RoomGame): Promise<void> {
  await waitFor('the prompt for the game file', () => asksForFile(game))
  await run.atPrompt?.(game)
  await game.frame.setInputFiles('#dump', run.dump)
  void keptWrite(run, game)
}

/** Waits until the core runs; `asks` says whether the page may ask for the file. */
async function started(game: RoomGame, asks: boolean): Promise<void> {
  await waitFor(
    'the start of the game',
    async () => {
      const failed = await failedNote(game)
      if (failed !== undefined) throw new Error(`the page says: ${failed}`)
      if (!asks && (await asksForFile(game))) throw new Error('the page asks for the game file')
      return game.evaluate(() => {
        const { gen5 } = globalThis as unknown as {
          gen5: { started(): boolean; frames(): number }
        }
        return gen5.started() && gen5.frames() > 0
      })
    },
    START_MS,
  )
}

/** The sound after the press: it runs, or the page asks for a click on the game. */
async function openSound({ shots }: RoomRun, game: RoomGame): Promise<Sound> {
  const first = await settledSound(game)
  const clicked = first.state !== 'running' && (await asksForClick(game))
  if (!clicked) return { ...first, by: 'the press alone', deaf: noDevice(first, false) }
  await shots.red('click-to-start')
  await game.locator('#room-note').click()
  const now = await settledSound(game)
  return { ...now, by: 'a click on the game', deaf: noDevice(now, true) }
}

/** The game's context: its store follows the page's `irvAddon`, and Blue answers in between. */
function gameCtx(run: RoomRun, room: string, game: RoomGame, friend: Friend): GameCtx {
  const store = new Map<string, unknown>()
  return {
    tabs: { store },
    p: game,
    room,
    module: run.module,
    numbers: run.numbers,
    frames: run.options.frames,
    deadline: run.deadline,
    seen: new Set(),
    misses: run.report.misses,
    at: {},
    menus: 0,
    keys: 0,
    taps: 0,
    parties: { checked: 0, same: 0 },
    watch: {
      round: async () => {
        await refreshStore(game, store)
        await friend.sendIn()
        if (run.foes) await lookForWords({ game }, run.foes)
      },
      menu: () => undefined,
    },
  }
}

/** The press of "Play in Black 2" in the battle `room`, up to the running game; `asks` for the
 * first battle, whose page asks for the game file. */
export async function startGame(run: RoomRun, room: string, asks: boolean): Promise<RoomBattle> {
  const { red, report } = run
  const button = red.locator('#irv-play')
  await button.waitFor({ timeout: 60_000 })
  await run.shots.red('before-the-press')
  const before = { view: await seen({ s: red, room }), loads: run.loads() }
  const pressed = Date.now()
  await button.click()
  const game = await roomGame(red)
  await waitFor("the room's page with its port", () => game.locator('#room-back').isEnabled())
  if (asks) await pickFile(run, game)
  await started(game, asks)
  const { ok, saw } = ranCore(await hook(game).figures(), run.ownCore)
  report.check('core', ok, `${room}: ${saw}`)
  report.note(`${room}: the first picture ${seconds(pressed)} after the press`)
  const sound = await openSound(run, game)
  log(`the sound: ${JSON.stringify(sound)}`)
  await hook(game).uncapped()
  const chance = {
    random: (below: number) => run.prng.random(below),
    double: run.options.format === DOUBLES_FORMAT,
  }
  const clicking = friendIn(run.options.client, run.blue, room, chance)
  const friend = run.options.whole ? answering(clicking, run, room) : clicking
  const ctx = gameCtx(run, room, game, friend)
  return { run, room, game, ctx, friend, before, pressed, sound, turn: { from: pressed } }
}

/** Listens at a menu, at the game's normal pace, for the check `name`. A context that stands still
 * would hold the core. */
export async function listen(
  { run, game, sound }: RoomBattle,
  name: 'sound' | 'reloadBack' = 'sound',
): Promise<void> {
  if (sound.deaf) {
    run.report.open(name, `this machine has no sound device; it took ${sound.by}`)
    return
  }
  if (sound.state !== 'running') {
    run.report.check(name, false, `the context is ${sound.state} after ${sound.by}`)
    return
  }
  await hook(game).uncapped(false)
  await pause(LISTEN_AFTER_MS)
  const { ok, line } = heardIn(await readSamples(game))
  await hook(game).uncapped()
  run.report.check(name, ok, `running after ${sound.by}; ${line}`)
}

/** What a menu comes after: its name, and the ID of the request that the run answered there. */
export type Before = Pick<OpenMenu, 'name'> & Partial<Pick<OpenMenu, 'rqid'>>

/** Waits for the game's next menu, with both parties read there; `end` once the battle ended. */
export async function menuOrEnd(
  battle: RoomBattle,
  after: Before,
  ms = TURN_MS,
): Promise<OpenMenu | 'end'> {
  const { ctx, run } = battle
  const { name, rqid } = after
  const open = await within(waitMenu(ctx, rqid), ms, `the wait for the menu after ${name}`)
  if (open === 'end') return open
  await checkBoxes(run.red, run.report.misses, open.name)
  await checkParties(ctx, open.name)
  await checkFoesAt(battle, open.name)
  return open
}

/** `menuOrEnd`, but throws at the battle's end. */
async function menuWithin(battle: RoomBattle, ms: number, after: Before): Promise<OpenMenu> {
  const open = await menuOrEnd(battle, after, ms)
  if (open !== 'end') return open
  throw new Error(`the battle ended after ${after.name}, before the run's scenes did`)
}

export const nextMenu = (battle: RoomBattle, after: Before): Promise<OpenMenu> =>
  menuWithin(battle, TURN_MS, after)

/** The first menu of the battle, and how long it took from the press. */
export async function firstMenu(battle: RoomBattle): Promise<{ open: OpenMenu; took: string }> {
  const open = await menuWithin(battle, FIRST_MENU_MS, { name: 'the press' })
  return { open, took: seconds(battle.pressed) }
}

/** The page loaded once since the press. */
export function checkLoads({ run, room, before }: RoomBattle, when: string): void {
  const loads = run.loads() - before.loads
  run.report.check('loads', loads === 1, `${room}, ${when}: ${String(loads)} loads`)
}

/** What the page and the run stand at after a fault; a page that does not answer adds nothing. */
export async function atFault({ game, run }: RoomBattle): Promise<void> {
  const look = async () => {
    log(`at the fault: ${JSON.stringify(await livePage(game).progress())}`)
    log(`at the fault: ${JSON.stringify(await hook(game).runReport())}`)
    log(`at the fault: the note says ${String(await failedNote(game))}`)
  }
  await within(look(), 60_000, 'the look at the fault').catch((error: unknown) => {
    log(String(error))
  })
  await within(run.shots.red('fault'), 60_000, 'the picture of the fault').catch(() => undefined)
}

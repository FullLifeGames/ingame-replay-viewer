// The sceneries and the picture walk in the real Black 2 in Showdown's battle room (#273), at the
// menus of a battle that holds what a change could harm (gen5-room-scenery-teams.ts). The first
// battle: an empty shelf, a change at the menu, a whole walk of every place, a change right after
// U-turn's pick and one at its party list, and one with the foe in the air. The second starts from
// the kept file with every picture; the run then forgets the file and ends a walk by "Stop", by the
// turn and by the battle's last message, and holds the page's frames back during one
// (gen5-room-scenery-second.ts). At every menu the game must hold the battle that Showdown shows.
import { SCENERY_NOTES } from '../src/web/gen5/scenery-rows.ts'
import { livePage, shot } from './gen5-live-page.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { pause } from './gen5-live-waits.ts'
import { hook } from './gen5-moment-follow.ts'
import { checkLoads, nextMenu, type RoomBattle } from './gen5-room-battle.ts'
import { endBattle } from './gen5-room-end.ts'
import {
  choose,
  footWord,
  listTop,
  panelOpen,
  roomShot,
  standing,
} from './gen5-room-scenery-panel.ts'
import { momentAt } from './gen5-room-scenery-read.ts'
import {
  bluePicks,
  changeAt,
  must,
  playTurnOf,
  redPicks,
  sameAt,
  startWalk,
  tileCount,
  walkOver,
  walkTo,
} from './gen5-room-scenery-steps.ts'
import { SCENERY_TURNS } from './gen5-room-scenery-teams.ts'
import {
  battleFaults,
  liftVerdict,
  type Moment,
  momentLine,
  walkVerdict,
} from './gen5-room-scenery-verdict.ts'
import {
  filledTiles,
  isCapped,
  keptRows,
  PLACE_NAMES,
  savePictures,
  startWatch,
} from './gen5-room-scenery-watch.ts'
import { heardIn, readSamples } from './gen5-room-sound.ts'
import { picksOf } from './gen5-room-top-picks.ts'
import { waitFor } from './live-room-game.ts'

/** The film set's beach, which the run comes back to. */
export const BEACH = 'studio_5_1'
/** Two more places: one under the turn of U-turn, one chosen at its party list. */
const [FOREST, CAVE] = ['lostlorn_forest', 'mistralton_cave'] as const
/** The walk's picture at which the run looks at the room. */
const MIDDLE = 12
const ROW_MS = 60_000
/** As long as a choice at the party list is seen to wait. */
const HELD_MS = 3_000
/** EmulatorJS's own keys for X and A, each held for a few of the game's frames. */
const GAME_KEYS = ['a', 'z', 'z']
const KEY_MS = 150

/** The picked file brought no picture, though a row of another one lay there (`plantRow`). */
export async function checkNew(battle: RoomBattle): Promise<void> {
  const { game, run } = battle
  await panelOpen(battle, true)
  const without = async () => !(await keptRows(game)).row
  const gone = await waitFor('the store without the old row', without, ROW_MS).catch(() => false)
  const tiles = await tileCount(battle)
  const saw = `the old row ${gone ? 'is gone' : 'stays'}, ${String(tiles)} tiles hold a picture`
  run.report.check('sceneryNew', gone && tiles === 0, saw)
  await roomShot(battle, 'panel-empty')
}

/** Checks that a walk left the battle at `open` as it was `before`, with no key taken. */
export async function checkUnchanged(
  battle: RoomBattle,
  open: OpenMenu,
  before: Moment,
): Promise<void> {
  const after = await momentAt(battle, open)
  const faults = battleFaults(before, after)
  const saw = faults.join('; ') || `as before: ${momentLine(after)}`
  must(battle, 'sceneryUnchanged', { ok: faults.length === 0, saw })
}

/** The speed cap is back and the game sounds, with no word of the run to the core in between. */
async function checkLift(battle: RoomBattle): Promise<void> {
  const { game, run, sound } = battle
  const capped = await isCapped(game)
  const from = { at: Date.now(), frames: await livePage(game).frames() }
  const heard = sound.deaf ? undefined : heardIn(await readSamples(game))
  const ms = Date.now() - from.at
  const frames = (await livePage(game).frames()) - from.frames
  const { ok, saw } = liftVerdict(capped, heard)
  if (heard) run.report.note(`after the walk ${((1000 * frames) / ms).toFixed(0)} frames a second`)
  if (ok === 'open') run.report.open('sceneryLift', saw)
  else run.report.check('sceneryLift', ok, saw)
}

/** The keys that lead from the menu to a move, pressed into the covered game. */
async function keysUnderCover(battle: RoomBattle): Promise<void> {
  await panelOpen(battle, false)
  await battle.game.locator('#game').evaluate((place) => {
    ;(place as unknown as { focus(): void }).focus()
  })
  for (const key of GAME_KEYS) {
    await battle.run.red.keyboard.press(key, { delay: KEY_MS })
  }
  await panelOpen(battle, true)
}

/** Turn 2's whole walk. In the middle of it the keys of a pick reach no game. */
async function wholeWalk(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { game, run } = battle
  const before = await sameAt(battle, open)
  const picks = await picksOf(battle)
  await startWalk(battle)
  await walkTo(battle, MIDDLE)
  await listTop(battle)
  await roomShot(battle, 'walk-middle')
  await keysUnderCover(battle)
  await walkOver(battle, 'whole', true)
  await waitFor('the kept pictures', async () => (await keptRows(game)).row, ROW_MS)
  const rows = await keptRows(game)
  savePictures(rows, `${run.options.frames}/places`)
  const tiles = await filledTiles(game)
  must(battle, 'sceneryWalk', walkVerdict({ places: PLACE_NAMES, row: rows.pictures, tiles }))
  const more = (await picksOf(battle)) - picks
  if (more > 0) run.report.misses.push(`${String(more)} picks went out under the cover`)
  await checkLift(battle)
  await checkUnchanged(battle, open, before)
  await listTop(battle)
  await roomShot(battle, 'panel-full')
  await panelOpen(battle, false)
  await hook(game).uncapped()
}

/** U-turn: a choice right after its pick, and one at its party list, which waits. */
async function uturn(battle: RoomBattle, open: OpenMenu): Promise<OpenMenu> {
  const { game, run } = battle
  const [, { red, blue }] = SCENERY_TURNS
  await redPicks(battle, open, red)
  await panelOpen(battle, true)
  await choose(battle, FOREST)
  const stood = await standing(battle)
  await run.shots.red('scenery-after-the-pick')
  await bluePicks(battle, blue)
  const list = await nextMenu(battle, open)
  const picked = `${stood} stands, then the menu ${list.menu}`
  run.report.check('sceneryPick', stood === FOREST && list.menu === 'midTurn', picked)
  await choose(battle, CAVE)
  await pause(HELD_MS)
  const word = await footWord(battle)
  const waits = (await livePage(game).progress())?.scenery
  await run.shots.red('scenery-at-the-list')
  await panelOpen(battle, false)
  await redPicks(battle, list, 'ferrothorn')
  const next = await nextMenu(battle, list)
  const then = await standing(battle)
  const held = `at the list ${String(waits)} stands and the foot says "${word}", at the next menu ${then}`
  const noted = word === SCENERY_NOTES['after-pick']
  run.report.check('sceneryList', waits === FOREST && noted && then === CAVE, held)
  return next
}

/** The change with the foe in the air, with the game's own picture before and after. */
async function inTheAir(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { game, run } = battle
  await shot(game, run.options.frames, 'air-before')
  await changeAt(battle, open, BEACH, 'sceneryAir')
  await shot(game, run.options.frames, 'air-after')
}

/** The first battle from its first menu `first` on, to its end. */
export async function playSceneries(battle: RoomBattle, first: OpenMenu): Promise<void> {
  const { run, game } = battle
  const [sand, , rocks, curse] = SCENERY_TURNS
  await startWatch(game)
  await checkNew(battle)
  await changeAt(battle, first, BEACH, 'sceneryChange')
  await roomShot(battle, 'beach')
  const walked = await playTurnOf(battle, first, sand)
  await wholeWalk(battle, walked)
  const third = await uturn(battle, walked)
  await sameAt(battle, third)
  const air = await playTurnOf(battle, third, rocks)
  await inTheAir(battle, air)
  const last = await playTurnOf(battle, air, curse)
  await sameAt(battle, last)
  await run.shots.red('scenery-last-menu')
  run.report.check('turns', true, 'four turns, each up to its next menu')
  partiesSame(battle)
  checkLoads(battle, 'after the last turn')
  await endBattle(battle)
}

/** At each menu the parties were those of the request. */
export function partiesSame({ run, ctx }: RoomBattle): void {
  const { checked, same } = ctx.parties
  const saw = `${String(same)} of ${String(checked)} menus`
  run.report.check('parties', checked > 0 && same === checked, saw)
}

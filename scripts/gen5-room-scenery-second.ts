// The run's walks that do not end by themselves (#273): in the second battle of a single, after the
// run forgot the game file, "Stop", a turn that comes while the page gets no frame for some seconds,
// a turn that Red's own pick starts, and the battle's last message; and in a double a walk without
// a kept file and one that the turn ends. See gen5-room-scenery.ts.
import { DOUBLES_FORMAT } from '../src/web/practice/live-names.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import {
  checkLoads,
  firstMenu,
  nextMenu,
  type RoomBattle,
  type RoomRun,
  startGame,
} from './gen5-room-battle.ts'
import { closeAtEnd, endBattle } from './gen5-room-end.ts'
import { BEACH, checkNew, checkUnchanged, partiesSame } from './gen5-room-scenery.ts'
import { forgetFile, panelOpen, pressWalk, standing } from './gen5-room-scenery-panel.ts'
import {
  bluePicks,
  changeAt,
  onShowdown,
  sameAt,
  startWalk,
  tileCount,
  walkOver,
  walkTo,
} from './gen5-room-scenery-steps.ts'
import { SCENERY_TEAMS } from './gen5-room-scenery-teams.ts'
import {
  backgroundVerdict,
  cutVerdict,
  type Look,
  stopVerdict,
} from './gen5-room-scenery-verdict.ts'
import {
  background,
  filledTiles,
  keptRows,
  PLACE_NAMES,
  startWatch,
} from './gen5-room-scenery-watch.ts'
import { clickPlace } from './gen5-room-top-double.ts'
import { waitFor } from './live-room-game.ts'
import { challengeAgain } from './live-room-view.ts'

const BACK_MS = 5_000
/** Pictures that a walk goes on for, to show that nothing ended it. */
const ON = 3
/** The picture of a double's walk at which the file goes: as many places stay for the next one. */
const FORGOTTEN_AT = 20
/** A double's choice: its walk ends at the scenery that the battle stands in. */
const LAST_PLACE = PLACE_NAMES.at(-1) ?? ''

/** The store and the panel hold no picture once the file is forgotten, or the store alone after a
 * walk `when` no file was kept. */
async function checkForgotten(battle: RoomBattle, when: string, tiles = false): Promise<void> {
  const { file, row } = await keptRows(battle.game)
  const filled = tiles ? await tileCount(battle) : 0
  const saw = `${when}: the store holds ${row ? 'a' : 'no'} row, ${String(filled)} tiles are filled`
  battle.run.report.check('sceneryForget', !file && !row && filled === 0, saw)
}

/** The second battle stands in the choice of the first, with every picture and without a walk. */
async function checkSecond(battle: RoomBattle): Promise<void> {
  await panelOpen(battle, true)
  const [stands, tiles] = [await standing(battle), await tileCount(battle)]
  const top = await battle.game.locator('#room-sceneries .sceneries-top').isVisible()
  const ok = stands === BEACH && tiles === PLACE_NAMES.length && !top
  const offer = top ? 'still offers a walk' : 'offers no walk'
  battle.run.report.check(
    'scenerySecond',
    ok,
    `${stands}, ${String(tiles)} tiles; the panel ${offer}`,
  )
  await battle.run.shots.red('scenery-second-battle')
}

/** The places that the walk went past without a picture, with `timers` of the page's held back in it. */
async function missedPlaces(battle: RoomBattle, timers: number) {
  const tiles = await filledTiles(battle.game)
  const last = Math.max(...tiles.map((place) => PLACE_NAMES.indexOf(place)))
  return backgroundVerdict(PLACE_NAMES.slice(0, last + 1), tiles, timers)
}

/** Checks the end of a walk that a message cut, with the chosen scenery `stands` back. */
const cut = ({ run }: RoomBattle, looks: readonly Look[], name: 'sceneryCut' | 'sceneryEnd') => {
  const stands = run.options.format === DOUBLES_FORMAT ? LAST_PLACE : BEACH
  const { ok, saw } = cutVerdict(looks, stands)
  run.report.check(name, ok, saw)
}

async function stopped(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const before = await sameAt(battle, open)
  await startWalk(battle)
  await walkTo(battle, 4)
  await pressWalk(battle, 'Stop')
  const { ok, saw } = stopVerdict(await walkOver(battle, 'stopped'), BEACH)
  battle.run.report.check('sceneryStop', ok, saw)
  await checkUnchanged(battle, open, before)
  await checkForgotten(battle, 'after the walk')
}

/** Red picks on Showdown while Blue still thinks: the walk goes on until Blue's pick. */
async function redFirst(battle: RoomBattle, open: OpenMenu): Promise<OpenMenu> {
  const { game, run } = battle
  const from = await tileCount(battle)
  await startWalk(battle)
  await walkTo(battle, from + ON)
  const { asked, timers, frames } = await background(game, BACK_MS)
  run.report.note(
    `${String(BACK_MS / 1000)} s in the back: the page set ${String(timers)} timers and asked for ${String(asked)} frames, the game played ${String(frames)}`,
  )
  await walkTo(battle, from + 2 * ON)
  await onShowdown(battle, run.module.optionFor(open.request, 'sandstorm'))
  const at = await tileCount(battle)
  await walkTo(battle, at + ON)
  run.report.check('sceneryAlone', true, `picked at picture ${String(at)}, ${String(ON)} more came`)
  await run.shots.red('scenery-picked-in-the-walk')
  await bluePicks(battle, 'swordsdance')
  cut(battle, await walkOver(battle, 'red-first'), 'sceneryCut')
  const { ok, saw } = await missedPlaces(battle, timers)
  run.report.check('sceneryBack', ok, saw)
  return nextMenu(battle, open)
}

/** Blue has picked, so Red's pick in the walk brings the turn. */
async function blueFirst(battle: RoomBattle, open: OpenMenu): Promise<OpenMenu> {
  await bluePicks(battle, 'spikes')
  const from = await tileCount(battle)
  await startWalk(battle)
  await walkTo(battle, from + ON)
  await onShowdown(battle, battle.run.module.optionFor(open.request, 'earthquake'))
  cut(battle, await walkOver(battle, 'blue-first'), 'sceneryCut')
  return nextMenu(battle, open)
}

/** Blue forfeits in the walk. */
async function atTheEnd(battle: RoomBattle): Promise<void> {
  const from = await tileCount(battle)
  await startWalk(battle)
  await walkTo(battle, from + ON)
  await battle.friend.forfeit()
  cut(battle, await walkOver(battle, 'forfeit'), 'sceneryEnd')
  await closeAtEnd(battle)
}

/** The second battle, after the one in `last`. */
export async function playSecond(run: RoomRun, last: string): Promise<void> {
  const { red, blue, options } = run
  const windows = { red, blue, client: options.client, blueTeam: SCENERY_TEAMS.blue }
  const room = await challengeAgain(windows, SCENERY_TEAMS.red, last)
  const battle = await startGame(run, room, false)
  const { open } = await firstMenu(battle)
  await startWatch(battle.game)
  await checkSecond(battle)
  await forgetFile(battle)
  await checkForgotten(battle, 'right after it', true)
  await stopped(battle, open)
  const second = await redFirst(battle, open)
  await sameAt(battle, second)
  const third = await blueFirst(battle, second)
  await sameAt(battle, third)
  await atTheEnd(battle)
  partiesSame(battle)
  checkLoads(battle, 'after the last walk')
}

/** A double: a change, a walk during which the file is forgotten, and one that the turn ends after
 * a pick before it and one in it. */
export async function playDouble(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run, game } = battle
  await startWatch(game)
  await checkNew(battle)
  await changeAt(battle, open, LAST_PLACE, 'sceneryChange')
  const before = await sameAt(battle, open)
  await startWalk(battle)
  await walkTo(battle, FORGOTTEN_AT)
  await forgetFile(battle)
  const emptied = async () => (await tileCount(battle)) < FORGOTTEN_AT
  await waitFor('the emptied tiles', emptied)
  await walkOver(battle, 'forgotten')
  await checkUnchanged(battle, open, before)
  await checkForgotten(battle, 'after the walk')
  await clickPlace(battle, open, 0)
  await battle.friend.move()
  const from = await tileCount(battle)
  await startWalk(battle)
  await walkTo(battle, from + 1)
  await clickPlace(battle, open, 1)
  cut(battle, await walkOver(battle, 'double'), 'sceneryCut')
  const next = await nextMenu(battle, open)
  await sameAt(battle, next)
  run.report.check('turns', true, 'one turn, up to the next menu')
  partiesSame(battle)
  checkLoads(battle, 'after the turn')
  await endBattle(battle)
}

// The steps of the run with the sceneries in Showdown's battle room (#273): a pick of each player by
// name, a change of the scenery with the battle read before and after, and the picture walk from its
// press to the lift of the cover. gen5-room-scenery.ts makes the scenes of them, and
// gen5-room-scenery-verdict.ts judges what they saw. A change or a walk that fails its check ends
// the run, since every later scene builds on both.
import { clientFlow } from './gen5-live-practice-client.ts'
import { livePage } from './gen5-live-page.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { hook } from './gen5-moment-follow.ts'
import { nextMenu, type RoomBattle } from './gen5-room-battle.ts'
import type { Option } from './gen5-room-picks.ts'
import type { RoomCheck } from './gen5-room-report.ts'
import { choose, panelOpen, pressWalk, roomShot, standing } from './gen5-room-scenery-panel.ts'
import { momentAt } from './gen5-room-scenery-read.ts'
import {
  changeVerdict,
  type Judged,
  type Look,
  type Moment,
  momentLine,
  showdownFaults,
  walkTimes,
} from './gen5-room-scenery-verdict.ts'
import { filledTiles, saveLifts, takeJump, takeLooks } from './gen5-room-scenery-watch.ts'
import { inGame } from './gen5-room-scenes.ts'
import { buttonOf, clickShowdown } from './gen5-room-top-picks.ts'
import { openRequest } from './live-emerald-room-whole-turns.ts'
import { waitFor } from './live-room-game.ts'

const WALK_MS = 8 * 60_000
const ASKED_MS = 60_000

/** Checks `judged` under `name`; throws where it missed. */
export function must({ run }: RoomBattle, name: RoomCheck, { ok, saw }: Judged): void {
  run.report.check(name, ok, saw)
  if (!ok) throw new Error(`${name}: ${saw}`)
}

/** The battle at the menu `open`, where the game has to hold what Showdown shows. */
export async function sameAt(battle: RoomBattle, open: OpenMenu): Promise<Moment> {
  const moment = await momentAt(battle, open)
  const faults = showdownFaults(moment)
  const saw = `${open.name}: ${faults.join('; ') || momentLine(moment)}`
  battle.run.report.check('scenerySame', faults.length === 0, saw)
  return moment
}

/** Chooses `place` at the menu `open`, with the battle read before and after. */
export async function changeAt(
  battle: RoomBattle,
  open: OpenMenu,
  place: string,
  name: RoomCheck,
): Promise<void> {
  const before = await sameAt(battle, open)
  await panelOpen(battle, true)
  await choose(battle, place)
  const stood = await standing(battle)
  must(battle, name, changeVerdict([before, await momentAt(battle, open)], stood, place))
  await panelOpen(battle, false)
}

/** Red's pick `option`: on Showdown's buttons in the top screen, else through Showdown's client, as
 * a pick in Showdown's view goes out. */
export async function onShowdown(battle: RoomBattle, { choice }: Option): Promise<void> {
  const { run, room } = battle
  if (run.options.view === 'top') {
    await clickShowdown(battle, buttonOf(battle, choice))
    return
  }
  await clientFlow(run.options.client).send(run.red, `/choose ${choice}`, room)
}

/** Red's pick of `wanted`, a move's ID or a species', where the player of this view makes it. */
export async function redPicks(battle: RoomBattle, open: OpenMenu, wanted: string): Promise<void> {
  const option = battle.run.module.optionFor(open.request, wanted)
  if (battle.run.options.view === 'top') await onShowdown(battle, option)
  else await inGame(battle, open, option, open.menu !== 'turn')
}

/** The place from 1 of the move `wanted` in Blue's own request. */
function placeOf(json: string, wanted: string): number | undefined {
  const { active } = JSON.parse(json) as {
    active?: readonly { moves: readonly { id: string }[] }[]
  }
  const at = active?.[0]?.moves.findIndex(({ id }) => id === wanted) ?? -1
  return at < 0 ? undefined : at + 1
}

/** Blue's move `wanted`, by its client's own command. */
export async function bluePicks({ run, room, turn }: RoomBattle, wanted: string): Promise<void> {
  const place = await waitFor(
    `Blue's request with ${wanted}`,
    async () => {
      const request = await run.blue.evaluate(openRequest, room)
      return request === undefined ? undefined : placeOf(request.json, wanted)
    },
    ASKED_MS,
  )
  const send = clientFlow(run.options.client).send
  await send(run.blue, `/choose move ${String(place)}`, room)
  turn.from = Date.now()
}

/** Both players' picks at `open`, and the game's next menu. */
export async function playTurnOf(
  battle: RoomBattle,
  open: OpenMenu,
  { red, blue }: { readonly red: string; readonly blue: string },
): Promise<OpenMenu> {
  await redPicks(battle, open, red)
  await bluePicks(battle, blue)
  return nextMenu(battle, open)
}

const walks = async ({ game }: RoomBattle) => (await livePage(game).progress())?.pictures === true

export const tileCount = async ({ game }: RoomBattle) => (await filledTiles(game)).length

/** Presses "Take the pictures" at the game's own speed, and waits for the walk's cover. */
export async function startWalk(battle: RoomBattle): Promise<void> {
  const { game } = battle
  await hook(game).uncapped(false)
  await panelOpen(battle, true)
  await takeLooks(game)
  await takeJump(game)
  await pressWalk(battle, 'Take the pictures')
  await waitFor('the walk', () => walks(battle), WALK_MS)
}

/** Waits until `count` tiles show a picture; throws where the walk ended before. */
export async function walkTo(battle: RoomBattle, count: number): Promise<void> {
  const there = async () => {
    if ((await tileCount(battle)) >= count) return true
    if (await walks(battle)) return false
    throw new Error(`the walk ended before picture ${String(count)}`)
  }
  await waitFor(`picture ${String(count)} of the walk`, there, WALK_MS)
}

/** Waits for the walk's end and gives what the page showed of it. The run goes on without the speed
 * cap, unless `capped`. */
export async function walkOver(
  battle: RoomBattle,
  name: string,
  capped = false,
): Promise<readonly Look[]> {
  const { game, run } = battle
  const gone = async () => !(await walks(battle)) && (await game.locator('#cover').isHidden())
  await waitFor('the end of the walk', gone, WALK_MS)
  const looks = await takeLooks(game)
  const jump = String(await takeJump(game))
  run.report.note(`the walk ${name}: ${walkTimes(looks)}; the hook missed ${jump} frames at most`)
  await saveLifts(game, run.options.frames, name)
  await roomShot(battle, `after-${name}`)
  if (!capped) await hook(game).uncapped()
  return looks
}

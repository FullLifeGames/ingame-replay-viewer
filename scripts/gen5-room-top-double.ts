// A double's turns of the run in Showdown's battle room with Black 2's top screen alone (#257):
// a move for each of the two Pokémon on Showdown's buttons, with a target where the client asks
// for one. The server's log names each by its nickname; the game hands out no pick.
import { SHOWDOWN_BUTTONS } from '../e2e/live-room-windows.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { pause } from './gen5-live-waits.ts'
import type { RoomBattle } from './gen5-room-battle.ts'
import { sideOf } from './gen5-room-scenes.ts'
import { checkLine, checkWhere, clickShowdown, picksOf } from './gen5-room-top-picks.ts'
import { playTurn } from './gen5-room-turn.ts'
import { waitFor } from './live-room-game.ts'
import { type By, type Made, moverOf, saidOf, shownIn, standing } from './live-room-log.ts'

/** For the client to draw a move's targets, or the next Pokémon's moves. */
const DRAW_MS = 1_500
const LOG_MS = 90_000

interface Clicked {
  readonly made: Made
  readonly by: By
}

/** The places of the moves that the Pokémon at `place` may pick, and their names; none without a
 * Pokémon there that can pick. */
function choiceAt({ request }: OpenMenu, place: number) {
  if (request.requestType !== 'move') return undefined
  const mon = request.side.pokemon[place]
  if (mon === undefined || mon.condition.endsWith(' fnt')) return undefined
  const moves = request.active[place]?.moves ?? []
  const usable = moves.flatMap((move, at) =>
    'disabled' in move && move.disabled ? [] : [{ at, name: move.name }],
  )
  return usable.length === 0 ? undefined : { usable }
}

/** Clicks a move of the Pokémon at `place`, and its target where one is asked; none for a place
 * without a Pokémon that can pick. */
export async function clickPlace(
  battle: RoomBattle,
  open: OpenMenu,
  place: number,
): Promise<Clicked | undefined> {
  const { run } = battle
  const choice = choiceAt(open, place)
  if (choice === undefined) return undefined
  const { at, name } = run.prng.sample(choice.usable)
  const buttons = SHOWDOWN_BUTTONS[run.options.client]
  await clickShowdown(battle, buttons.move(at + 1))
  await pause(DRAW_MS)
  if (await run.red.locator(buttons.targets).first().isVisible()) {
    await clickShowdown(battle, buttons.targets)
  }
  await pause(DRAW_MS)
  return { made: { kind: 'move', name }, by: moverOf(open.request, sideOf(open), place) }
}

/** What the log shows of one place's pick. */
export async function shownFor(battle: RoomBattle, turn: number, { by }: Pick<Clicked, 'by'>) {
  return waitFor(
    `the pick of ${by.name ?? by.side} in the server's log`,
    async () => {
      await battle.friend.sendIn()
      return shownIn(await battle.friend.log(), turn, by)
    },
    LOG_MS,
  )
}

/** A move and its target for each place that can pick, on Showdown's buttons. */
export async function clickPlaces(battle: RoomBattle, open: OpenMenu): Promise<Clicked[]> {
  const clicked: Clicked[] = []
  for (const place of [0, 1]) {
    const one = await clickPlace(battle, open, place)
    if (one !== undefined) clicked.push(one)
  }
  return clicked
}

/** Both places picked on Showdown, then the turn. */
export async function doubleTurn(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run } = battle
  await checkWhere(battle, 'topDouble', run.module.ROOM_SAID.turnBelow)
  const before = await picksOf(battle)
  const clicked = await clickPlaces(battle, open)
  await checkLine(battle, 'topDouble', run.module.ROOM_SAID.ownBelow)
  await run.shots.red(`${open.name}-picked-on-showdown`)
  const turn = await playTurn(battle, open)
  const verdicts: string[] = []
  const saw: string[] = []
  for (const one of clicked) {
    const shown = await shownFor(battle, turn, one)
    verdicts.push(standing(one.made, shown))
    saw.push(`picked ${saidOf(one.made)}, the log shows ${saidOf(shown)}`)
  }
  const more = (await picksOf(battle)) - before
  const line = `${saw.join('; ')}; ${String(more)} game picks`
  if (more !== 0 || verdicts.includes('other')) run.report.check('topDouble', false, line)
  else if (verdicts.includes('as made')) run.report.check('topDouble', true, line)
  else run.report.note(`no line for topDouble: ${line}`)
}

/** Sends in on Showdown what a double asks for, one or two Pokémon. */
export async function sendBoth(battle: RoomBattle): Promise<void> {
  const { run } = battle
  const { switches } = SHOWDOWN_BUTTONS[run.options.client]
  for (let place = 0; place < 2; place += 1) {
    if (!(await run.red.locator(switches).first().isVisible())) return
    await clickShowdown(battle, switches)
    await pause(DRAW_MS)
  }
}

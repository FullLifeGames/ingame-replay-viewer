// The run with a reload and a pick before it (#270, `--reload <turn> --picked`): at the turn's menu
// the player goes back to Showdown's view and picks there, Blue waits, and the tab is reloaded. On
// the way and at the turn's menu the status line must say that the pick stands. Then Blue switches,
// so that no move of his keeps the player's from coming, and the server's log must show the turn
// with the player's pick as made.
//
// The lines come from the frame page's text; that they stand where a player sees them comes from a
// picture that a person looks at: catching-up and picked-at-menu.
import { nextMenu, shot } from './live-emerald-room-battle.ts'
import { pickVerdict } from './live-emerald-room-checks.ts'
import type { Judged, TurnMenu } from './live-emerald-room-reload.ts'
import {
  backToShowdown,
  type Clicked,
  shownAfter,
  type TurnsWay,
} from './live-emerald-room-turns.ts'
import { askedAt } from './live-emerald-room-whole-turns.ts'
import { shownText, waitFor } from './live-room-game.ts'
import { shownIn } from './live-room-log.ts'
import { lineVerdict } from './live-room-reload.ts'

const LINE_MS = 30_000

/** The pick that stands: what was clicked on Showdown, and its turn. */
export interface Standing {
  readonly turn: number
  readonly clicked: readonly Clicked[]
}

/** Checks under `name` the line read against `wanted`; `ok` is false where it stood too late or the
 * game's place showed no turn. */
export function judgeLine(
  { run }: Pick<Judged, 'run'>,
  name: 'pickedWay' | 'pickedMenu',
  { line, wanted, place, ok = true }: { line: string; wanted: string; place: string; ok?: boolean },
): void {
  const verdict = lineVerdict(line, wanted)
  run.report.check(name, verdict.ok && ok, `${verdict.saw}, ${place}`)
}

/** A pick on Showdown's buttons from Showdown's view, which Blue does not answer yet. */
export async function pickBefore(battle: Judged, at: TurnMenu, way: TurnsWay): Promise<Standing> {
  await backToShowdown(battle)
  const clicked = await way.clicks(battle, at.request)
  await shot(battle.run, 'picked-on-showdown')
  return { turn: at.turn, clicked }
}

/** At the turn's menu after the reload: the line, then Blue's switch and what the log shows. */
export async function playPicked(battle: Judged, { turn, clicked }: Standing): Promise<void> {
  const { run, game, friend } = battle
  const menu = await nextMenu(battle, false)
  if (menu === 'ended') throw new Error('the battle ended before the pick that stands')
  const { faults } = await askedAt(battle, menu)
  battle.compared.push(faults)
  const wanted = run.picks.heldWords.menu
  const read = () => shownText(game, '#status')
  await waitFor('the line at the menu', async () => (await read()) === wanted, LINE_MS).catch(
    () => undefined,
  )
  judgeLine(battle, 'pickedMenu', {
    line: await read(),
    wanted,
    place: `menu of turn ${String(turn)}`,
  })
  await shot(run, 'picked-at-menu')
  await friend.switchOut()
  if (clicked.length === 0) run.report.check('pickedPlayed', false, 'no pick was clicked')
  for (const { made, by } of clicked) {
    const shown = await shownAfter(battle, (lines) => shownIn(lines, turn, by))
    const { verdict, saw } = pickVerdict(made, shown)
    run.report.check('pickedPlayed', verdict === 'found', saw)
  }
  await shot(run, 'picked-turn')
}

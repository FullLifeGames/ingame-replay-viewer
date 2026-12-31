// The run with the real Black 2 in Showdown's battle room that stands at a held knock-out (#267,
// `--held`). Blue's team stands at level 1, so Red's first pick on Showdown's button knocks out its
// lead whatever the server rolls, and Blue sends the next one in only when the run lets it. While
// Blue holds, the run sees that the line above the game says the wait and did not say it while the
// turn played, keeps a picture of the faint, and looks at the bar at each window size. Then Blue
// picks, and at Red's next menu the line is gone.
import { Teams } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'

import { PICK_WAITS } from '../src/web/practice/live-said.ts'
import { PRACTICE_FORMAT } from '../src/web/practice/live-names.ts'
import type { OpenMenu } from './gen5-live-practice-steps.ts'
import { pause } from './gen5-live-waits.ts'
import { log } from './gen5-page.ts'
import { checkLoads, nextMenu, type RoomBattle } from './gen5-room-battle.ts'
import { endBattle } from './gen5-room-end.ts'
import { buttonOf, clickShowdown } from './gen5-room-top-picks.ts'
import { blueMoves } from './gen5-room-turn.ts'
import { tour } from './gen5-room-views.ts'
import { requestIn } from './live-room-friend.ts'
import { lineAbove, waitFor } from './live-room-game.ts'
import type { PackedTeam } from './live-teams.ts'

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const FULL = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }

/** A foe at level 1 with a move that does nothing to Red's Pokémon. */
const weak = (species: string, ability: string, move: string): PokemonSet => ({
  ...{ name: species, species, ability, item: '', nature: 'Serious', gender: '' },
  ...{ moves: [move], evs: NONE, ivs: FULL, level: 1 },
})

export const HELD_SETS: readonly PokemonSet[] = [
  weak('Magikarp', 'Swift Swim', 'Splash'),
  weak('Lapras', 'Water Absorb', 'Rest'),
  weak('Tauros', 'Intimidate', 'Rest'),
  weak('Snorlax', 'Immunity', 'Rest'),
  weak('Ditto', 'Limber', 'Transform'),
  weak('Chansey', 'Serene Grace', 'Soft-Boiled'),
]

/** Blue's team in this run. */
export const HELD_FOE: PackedTeam = {
  name: 'Held run',
  format: PRACTICE_FORMAT,
  team: Teams.pack([...HELD_SETS]),
}

const SAMPLE_MS = 50
const WAIT_MS = 10 * 60_000
/** How long the game has to stand at the wait, with its line. */
const STILL_MS = 5_000

/** The run of the game, its phase and the line above it, at one look. */
export interface Sample {
  readonly phase: string
  readonly status: string
  readonly line: string
}

/** Holds the line `waits` to the game: it comes after the turn has played, stands with no run of
 * the game in hand and stays to the last look. */
export function waitVerdict(samples: readonly Sample[], waits: string) {
  const played = samples.filter(
    ({ phase, status, line }) => phase === 'playing' && status === 'running' && line !== waits,
  ).length
  const early = samples.filter(
    ({ status, line }) => line === waits && (status === 'running' || status === 'queued'),
  ).length
  const last = samples.at(-1)?.line ?? ''
  const ok = played > 0 && early === 0 && last === waits
  const saw =
    `${String(played)} looks while the turn played, the line said the wait in ` +
    `${String(early)} looks with a run in hand; at the end "${last}"`
  return { ok, saw }
}

interface HeldScope {
  gen5: { runReport(): { status: string }; live?: { progress(): { phase: string } } }
  irvHeld: Sample[]
  irvHeldTimer?: ReturnType<typeof setInterval>
  document: { querySelector(selector: string): { textContent: string } | null }
}

/** Runs in the frame: notes each change of the run, the phase and the line. */
function watchLine(every: number): void {
  const scope = globalThis as unknown as HeldScope
  if (scope.irvHeldTimer !== undefined) clearInterval(scope.irvHeldTimer)
  scope.irvHeld = []
  scope.irvHeldTimer = setInterval(() => {
    const { status } = scope.gen5.runReport()
    const phase = scope.gen5.live?.progress().phase ?? ''
    const line = scope.document.querySelector('#above-game p')?.textContent ?? ''
    const last = scope.irvHeld.at(-1)
    if (last?.status === status && last.phase === phase && last.line === line) return
    scope.irvHeld.push({ phase, status, line })
  }, every)
}

const samplesIn = ({ game }: RoomBattle): Promise<Sample[]> =>
  game.frame.evaluate(() => (globalThis as unknown as HeldScope).irvHeld)

const blueAsked = async ({ run, room }: RoomBattle): Promise<boolean> =>
  (await run.blue.evaluate(requestIn, room))?.forceSwitch !== undefined

/** Red's pick at the menu `open` on Showdown and Blue's, up to the game's stand at the wait. */
async function toTheWait(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run, game } = battle
  const option = run.module.heldPick(open.request)
  await game.frame.evaluate(watchLine, SAMPLE_MS)
  await clickShowdown(battle, buttonOf(battle, option.choice))
  await blueMoves(battle)
  const waits = async () => (await lineAbove(game)) === PICK_WAITS
  await waitFor('the line of the wait', waits, WAIT_MS).catch((error: unknown) => {
    run.report.misses.push(String(error))
  })
  await pause(STILL_MS)
}

/** While Blue holds its pick: the line, the faint and the picture, and the bar at each size. */
async function held(battle: RoomBattle): Promise<void> {
  const { run, friend } = battle
  const words = waitVerdict(await samplesIn(battle), PICK_WAITS)
  run.report.check('heldWords', words.ok, words.saw)
  const fainted = (await friend.log()).some((line) => line.startsWith('|faint|p2a: '))
  const asked = await blueAsked(battle)
  const saw = `the log ${fainted ? 'shows' : 'lacks'} the faint, Blue ${asked ? 'is' : 'is not'} asked`
  run.report.check('heldKo', fainted && asked, saw)
  await run.shots.red('held-ko')
  await tour(battle, 'held-ko')
}

/** The run's part from the first menu `open` of the battle on, to its end. */
export async function playHeld(battle: RoomBattle, open: OpenMenu): Promise<void> {
  const { run, game, ctx } = battle
  await toTheWait(battle, open)
  await held(battle)
  await battle.friend.sendIn()
  const next = await nextMenu(battle, open)
  const line = await lineAbove(game)
  const gone = next.menu === 'turn' && line !== PICK_WAITS
  run.report.check('heldNext', gone, `at the ${next.menu} menu the line reads "${line}"`)
  await run.shots.red('held-next-menu')
  log(`the next menu: ${next.name}`)
  run.report.check('turns', true, 'one turn, up to the next menu')
  checkLoads(battle, 'after the held knock-out')
  const { checked, same } = ctx.parties
  const parties = `${String(same)} of ${String(checked)} menus`
  run.report.check('parties', checked > 0 && same === checked, parties)
  await endBattle(battle)
}

// What the run in Showdown's battle room checks of a Random Battle beside its parties (#269): at
// each menu the foe's Pokémon in main RAM against the request that Blue's client holds, and in the
// text of the frame's page neither the call to pick a lead nor the placeholder species, which a
// battle with no Team Preview must never show. The game draws its own words on its canvas, which
// this text does not hold: the game's picture is judged from the run's frames.
import { Protocol } from '@pkmn/protocol'

import { PLACEHOLDER } from '../src/gen5/backend/live-party.ts'
import { type FoeView, foeMisses, viewOf } from './gen5-live-random-foes.ts'
import { gameFoes } from './gen5-live-random-read.ts'
import { clientFlow } from './gen5-live-practice-client.ts'
import type { RoomBattle, RoomRun } from './gen5-room-battle.ts'
import { log } from './gen5-page.ts'
import { openRequest } from './live-emerald-room-whole-turns.ts'
import type { Friend } from './live-room-friend.ts'

/** The words that the frame of a Random Battle must not show. The first opens the frame's
 * `WAITS_BELOW`, held here as plain Node cannot load the module that names it; the spec ties them. */
const UNWANTED = ['Pick your lead below', PLACEHOLDER.species] as const

/** What the run saw of the foes and of the words, over all its battles. */
export interface FoeTally {
  menus: number
  readonly misses: string[]
  readonly words: Set<string>
}

export const foeTally = (): FoeTally => ({ menus: 0, misses: [], words: new Set() })

/** The unwanted words that `text` holds. */
export const unwantedIn = (text: string): string[] =>
  UNWANTED.filter((words) => text.includes(words))

/** Looks at the text that the frame's page shows now. */
export async function lookForWords({ game }: Pick<RoomBattle, 'game'>, tally: FoeTally) {
  const text = await game.locator('body').innerText()
  for (const words of unwantedIn(text)) {
    if (!tally.words.has(words)) log(`MISS the frame shows "${words}"`)
    tally.words.add(words)
  }
}

/** The foe's party as Blue's client and the battle's log have it now. */
async function viewNow({ run, room, ctx }: RoomBattle): Promise<FoeView> {
  const request = await run.blue.evaluate(openRequest, room)
  if (request === undefined) throw new Error('Blue’s client holds no request')
  const { side } = JSON.parse(request.json) as { side?: { pokemon: Parameters<typeof viewOf>[0] } }
  return viewOf(side?.pokemon ?? [], ctx.battle?.played() ?? '', run.numbers.forms)
}

/** The foe's party at the menu `name`. */
export async function checkFoesAt(battle: RoomBattle, name: string): Promise<void> {
  const { run, ctx, game } = battle
  const tally = run.foes
  if (tally === undefined) return
  const held = await gameFoes(game, run.numbers, ctx.at)
  const view = await viewNow(battle)
  const misses = foeMisses(held, view).map((miss) => `${name}: ${miss}`)
  tally.menus += 1
  tally.misses.push(...misses)
  for (const miss of misses) log(`MISS ${miss}`)
  const listed = held.map(({ species, level, hp }) => `${species} L${String(level)} ${String(hp)}%`)
  log(`${name} foes: ${listed.join(', ')}; shown ${view.shown.join(', ')}`)
  await lookForWords(battle, tally)
}

/** The run's two checks of a Random Battle. */
export function reportFoes({ report, foes }: RoomRun): void {
  if (foes === undefined) return
  const { menus, misses, words } = foes
  const saw = misses.join('; ') || `${String(menus)} menus`
  report.check('foes', menus > 0 && misses.length === 0, saw)
  report.check('words', words.size === 0, [...words].join(', ') || 'neither showed')
}

/** A request that Showdown still holds this long after Blue's answer was refused. */
const AGAIN_MS = 45_000

/** `friend` as one who answers each request by the run's seed, a move or a switch, as a command of
 * its window, and by `default` where Showdown refused that. The run's wait calls it. */
export function answering(friend: Friend, run: RoomRun, room: string): Friend {
  let answered: { rqid: number; at: number } | undefined
  const sendIn = async () => {
    const request = await run.blue.evaluate(openRequest, room)
    if (request?.wait !== false) return
    const again = request.rqid === answered?.rqid
    if (again && Date.now() - (answered?.at ?? 0) < AGAIN_MS) return
    const parsed = Protocol.parseRequest(request.json as Protocol.RequestJSON)
    const choice = again ? 'default' : run.module.practicePick(parsed, run.prng).choice
    answered = { rqid: request.rqid, at: Date.now() }
    await clientFlow(run.options.client).send(run.blue, `/choose ${choice}`, room)
    log(`Blue picks ${choice}`)
  }
  return { ...friend, sendIn }
}

// What the near player does in the live run of the condition counts (#202, `--conditions`): a
// Blissey that a foe Taunts, Encores and, from another Pokémon, Wraps. Each act holds the pick
// that goes out and, where a scene calls for it, a pick the game must refuse first: a status
// move under Taunt, a move other than the encored one, a switch under Wrap. The act is chosen
// from the conditions that hold the front in the simulator; the verdict of a scene is not: it
// comes from what the page recorded (gen5-live-conditions-verdict.ts). Pure: loaded with
// gen5-live-conditions-battle.ts through Vite's module runner.
import type { Protocol } from '@pkmn/protocol'

import type { Menu } from '../src/gen5/menu.ts'
import { answerTo, type PlayerPick } from '../src/live/answer.ts'
import { gameOf, type Option } from './gen5-live-acts.ts'
import type { GamePick } from './gen5-live-keys.ts'

/** Every scene the run must show, in the order the battle brings them: the status move refused
 * under Taunt, the same move once Taunt has run down, another move than the encored one refused,
 * another move once Encore has ended, a switch refused under Wrap, the switch once Wrap ended. */
export const CONDITIONS_SCENES = [
  'taunt',
  'tauntEnd',
  'encore',
  'encoreEnd',
  'wrap',
  'wrapEnd',
] as const

export type ConditionsScene = (typeof CONDITIONS_SCENES)[number]

/** Which of the three conditions hold the near front, as the simulator has it. */
export interface Held {
  readonly taunt: boolean
  readonly encore: boolean
  readonly wrap: boolean
}

/** A pick the game must refuse, as Showdown's request names it and as the game's menu takes it,
 * and the scene its refusal shows. */
export interface Refusal {
  readonly pick: PlayerPick
  readonly game: GamePick
  readonly scene: ConditionsScene
}

/** One decision of the near player: a pick the game refuses first, if any, and the pick that goes
 * out, with the scene its going out shows, if any. */
export interface ConditionsAct {
  readonly menu: Menu
  readonly option: Option
  readonly scene?: ConditionsScene
  readonly refuse?: Refusal
}

/** The moves of Blissey the acts use, by ID: one that Taunt allows, one that it blocks, and a
 * third the run turns to once Encore has ended. */
const ATTACK = 'seismictoss'
const CALM = 'calmmind'
const HEAL = 'softboiled'

/** The Option of `pick` in `request`; throws where the simulator would refuse it, since a pick
 * that goes out must be one it takes. */
function optionOf(request: Protocol.MoveRequest, pick: PlayerPick): Option {
  const answer = answerTo(request, pick)
  if (!('choice' in answer)) {
    throw new Error(
      `request ${String(request.rqid)} refuses a pick that must go out: ${answer.reason}`,
    )
  }
  const id = pick.kind === 'move' ? request.active[0]?.moves[pick.slot]?.id : undefined
  return { choice: answer.choice.split('|')[0] ?? '', game: gameOf(request, pick), id }
}

/** The pick of the move `id` in `request`'s list. */
function moveOf(request: Protocol.MoveRequest, id: string): PlayerPick {
  const slot = request.active[0]?.moves.findIndex((move) => move.id === id) ?? -1
  if (slot === -1) throw new Error(`the front's request lists no ${id}`)
  return { kind: 'move', slot }
}

/** The pick of the first party member that is not in front and has not fainted. */
function benchOf(request: Protocol.MoveRequest): PlayerPick {
  const slot = request.side.pokemon.findIndex((mon) => !mon.active && !mon.fainted)
  if (slot === -1) throw new Error('the party has no member to switch to')
  return { kind: 'switch', slot }
}

/** The pick the game must refuse first at this menu, if a scene wants one not met yet. */
function refusalOf(
  request: Protocol.MoveRequest,
  held: Held,
  planned: ReadonlySet<ConditionsScene>,
): Refusal | undefined {
  const refusal = (pick: PlayerPick, scene: ConditionsScene): Refusal => ({
    pick,
    game: gameOf(request, pick),
    scene,
  })
  if (held.wrap && !planned.has('wrap')) return refusal(benchOf(request), 'wrap')
  if (held.taunt && !planned.has('taunt')) return refusal(moveOf(request, CALM), 'taunt')
  if (held.encore && !planned.has('encore')) return refusal(moveOf(request, HEAL), 'encore')
  return undefined
}

/** A rule of the pick that goes out: when it applies, the move it picks by ID, or the first move
 * of whoever stands in front (`FRONT`) or the first member on the bench (`BENCH`), and the scene
 * its going out shows. */
interface Rule {
  readonly when: boolean
  readonly id: string
  readonly scene?: ConditionsScene
}

const FRONT = 'front'
const BENCH = 'bench'

/** The rules in the order they are tried: after the switch another Pokémon stands in front, and its
 * first move goes; the switch once Wrap has ended; the encored move while Encore holds; another
 * move once it has ended; the status move once Taunt has run down; the attack that Taunt allows;
 * the status move before Encore, which will hold it; then the third move or the attack. */
function rulesOf(held: Held, planned: ReadonlySet<ConditionsScene>): Rule[] {
  const over = (scene: ConditionsScene, holds: boolean) => planned.has(scene) && !holds
  const unmet = (scene: ConditionsScene) => !planned.has(scene)
  return [
    { when: planned.has('wrapEnd'), id: FRONT },
    { when: over('wrap', held.wrap), id: BENCH, scene: 'wrapEnd' },
    { when: held.encore, id: CALM },
    { when: over('encore', held.encore) && unmet('encoreEnd'), id: HEAL, scene: 'encoreEnd' },
    { when: over('taunt', held.taunt) && unmet('tauntEnd'), id: CALM, scene: 'tauntEnd' },
    { when: held.taunt, id: ATTACK },
    { when: planned.has('tauntEnd') && unmet('encore'), id: CALM },
    { when: planned.has('encoreEnd'), id: HEAL },
    { when: true, id: ATTACK },
  ]
}

/** The pick that goes out, and the scene its going out shows. */
function pickOf(
  request: Protocol.MoveRequest,
  held: Held,
  planned: ReadonlySet<ConditionsScene>,
): { pick: PlayerPick; scene?: ConditionsScene } {
  const rule = rulesOf(held, planned).find(({ when }) => when)
  if (rule === undefined) throw new Error('no rule picks a move')
  const { id, scene } = rule
  const pick: PlayerPick =
    id === BENCH ? benchOf(request) : id === FRONT ? { kind: 'move', slot: 0 } : moveOf(request, id)
  return { pick, ...(scene && { scene }) }
}

/** What the near player does at `request`, given the conditions that hold its front and the
 * scenes planned so far. */
export function conditionsAct(
  request: Protocol.MoveRequest,
  held: Held,
  planned: ReadonlySet<ConditionsScene>,
): ConditionsAct {
  const { pick, scene } = pickOf(request, held, planned)
  const refuse = refusalOf(request, held, planned)
  return {
    menu: 'turn',
    option: optionOf(request, pick),
    ...(scene && { scene }),
    ...(refuse && { refuse }),
  }
}

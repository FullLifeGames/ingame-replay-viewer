// What the live double run's player does at each of its decisions (#199): a pick in Black 2's
// menus for both Pokémon, or the Showdown tab choosing while the menu stands open. The run needs
// every scene of a double (DOUBLE_SCENES), so each pick takes the answer that meets most of those
// still missing, the seeded chance deciding between equals: both fronts that faint with their own
// move bring the pair of forced places, a switch to Zoroark its disguise, Ally Switch its swap.
// Pure: loaded with gen5-live-double-battle.ts through Vite's module runner.
import type { Protocol } from '@pkmn/protocol'
import type { PRNG } from '@pkmn/sim'

import type { PlacePick } from '../src/live/answer.ts'
import type { Menu } from '../src/gen5/menu.ts'
import type { DoubleOption } from './gen5-live-double.ts'
import { doubleOptions } from './gen5-live-double-game.ts'

/** Every scene the live double run must show. The disguise, the swap and the winner come from the
 * log. */
export const DOUBLE_SCENES = [
  'firstClose',
  'close',
  'target1',
  'target2',
  'spread',
  'ally',
  'mixed',
  'twoFaints',
  'oneReserve',
  'disguise',
  'disguiseEnd',
  'swap',
  'winner',
] as const

export type DoubleScene = (typeof DOUBLE_SCENES)[number]

export type DoubleAct =
  | {
      readonly kind: 'pick'
      readonly menu: Menu
      readonly option: DoubleOption
      /** The scenes the answer shows, which the run counts once the page hands it out. */
      readonly scenes: readonly DoubleScene[]
    }
  | { readonly kind: 'close'; readonly option: DoubleOption }

/** What the acts read of the battle: the scenes planned so far, the turn and the chance. */
export interface DoubleState {
  readonly planned: Set<DoubleScene>
  readonly turn: number
  readonly prng: PRNG
}

/** Moves whose user faints. */
/** The move that swaps the user with its ally. */
const SWAPS = new Set(['allyswitch'])
const SELF_FAINT = new Set(['explosion', 'selfdestruct', 'memento', 'healingwish', 'lunardance'])
/** The turn from which the Showdown tab chooses first once more. */
const CLOSE_TURN = 4

type MoveRequest = Extract<Protocol.Request, { requestType: 'move' }>

const moveOf = (request: Protocol.Request, pick: PlacePick, place: number) =>
  pick.kind === 'move' && request.requestType === 'move'
    ? request.active[place]?.moves[pick.slot]
    : undefined

/** The party members that wait on the bench, alive. */
const benchOf = (request: Protocol.Request) =>
  (request.side?.pokemon ?? []).filter(({ active, fainted }) => !active && !fainted)

const isZoroark = (request: Protocol.Request, slot: number) =>
  request.side?.pokemon[slot]?.details.startsWith('Zoroark') === true

/** How many of the picks are a move whose user faints. */
const fainters = (request: Protocol.Request, picks: readonly PlacePick[]) =>
  picks.filter((pick, at) => SELF_FAINT.has(moveOf(request, pick, at)?.id ?? '')).length

/** The scenes the picks of a turn show: the targets, a spread move, an ally and a switch beside a
 * move. */
function turnScenes(request: MoveRequest, picks: readonly PlacePick[]): DoubleScene[] {
  const moves = picks.flatMap((pick, at) => (pick.kind === 'move' ? [{ pick, at }] : []))
  const targets = moves.map(({ pick }) => (pick.kind === 'move' ? pick.target : undefined))
  const spread = moves.some(({ pick, at }) => {
    const move = moveOf(request, pick, at)
    const kind = move !== undefined && 'target' in move ? move.target : undefined
    return kind === 'allAdjacent' || kind === 'allAdjacentFoes'
  })
  const switches = picks.filter(({ kind }) => kind === 'switch').length
  const seen: [DoubleScene, boolean][] = [
    ['target1', targets.includes(1)],
    ['target2', targets.includes(2)],
    ['ally', targets.some((target) => target !== undefined && target < 0)],
    ['spread', spread],
    ['mixed', moves.length === 1 && switches === 1],
  ]
  return seen.flatMap(([scene, is]) => (is ? [scene] : []))
}

/** The scenes a forced pair's request shows once the places fill. */
function forcedScenes(request: Protocol.Request): DoubleScene[] {
  if (request.requestType !== 'switch' || request.forceSwitch.length < 2) return []
  const bench = benchOf(request).length
  const fainted = request.forceSwitch.every((_, at) => request.side.pokemon[at]?.fainted)
  if (!fainted) return []
  return bench === 1 ? ['oneReserve'] : bench > 1 ? ['twoFaints'] : []
}

/** The scenes an answer shows, which `planned` lacks. */
function scenesOf(request: Protocol.Request, option: DoubleOption): DoubleScene[] {
  const forced = forcedScenes(request)
  return request.requestType === 'move' ? turnScenes(request, option.picks) : forced
}

/** The points for the steps that lead to the pair of forced places: both fronts that faint with
 * their own move while the bench holds two or more, then, with `twoFaints` met, one front less
 * until one reserve is left, then both. */
function faintPoints(request: Protocol.Request, option: DoubleOption, state: DoubleState) {
  const { planned } = state
  const bench = benchOf(request).length
  const faint = request.requestType === 'move' ? fainters(request, option.picks) : 0
  if (!planned.has('twoFaints')) return bench > 1 && faint === 2 ? 20 : 0
  if (planned.has('oneReserve')) return 0
  if (bench === 1) return faint === 2 ? 20 : 0
  return faint === 1 ? 8 : 0
}

/** How well an answer serves the scenes still missing: each scene it shows, and the steps that
 * lead to the pair of forced places or to Zoroark's disguise. */
function score(request: Protocol.Request, option: DoubleOption, state: DoubleState): number {
  const { planned } = state
  const missing = scenesOf(request, option).filter((scene) => !planned.has(scene))
  const slots = option.picks.flatMap((pick) => (pick.kind === 'switch' ? [pick.slot] : []))
  const zoroark = !planned.has('disguise') && slots.some((slot) => isZoroark(request, slot))
  const swaps = option.picks.some((pick, at) => SWAPS.has(moveOf(request, pick, at)?.id ?? ''))
  const swap = !planned.has('swap') && swaps
  return (
    10 * missing.length + faintPoints(request, option, state) + (zoroark ? 20 : 0) + (swap ? 10 : 0)
  )
}

/** The answer of the best score; the seeded chance chooses among equals. */
function best(request: Protocol.Request, options: readonly DoubleOption[], state: DoubleState) {
  const scores = options.map((option) => score(request, option, state))
  const top = Math.max(...scores)
  return state.prng.sample(options.filter((_, at) => scores[at] === top))
}

/** What the player does at `request`, whose menu is `menu`; records the scenes it plans. */
export function doubleActFor(request: Protocol.Request, menu: Menu, state: DoubleState): DoubleAct {
  const options = doubleOptions(request)
  if (options.length === 0) throw new Error(`request ${String(request.rqid)} takes no answer`)
  const { planned, turn } = state
  const option = best(request, options, state)
  const closes =
    menu === 'turn' && (!planned.has('firstClose') || (!planned.has('close') && turn >= CLOSE_TURN))
  if (closes) {
    planned.add(planned.has('firstClose') ? 'close' : 'firstClose')
    return { kind: 'close', option }
  }
  const scenes = scenesOf(request, option)
  for (const scene of scenes) planned.add(scene)
  return { kind: 'pick', menu, option, scenes }
}

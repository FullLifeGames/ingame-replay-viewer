// What the live run's player does at each of its decisions (#177): a pick in Black 2's menu, a pick
// the page must refuse first, the Showdown tab choosing while the menu stands open, the add-on
// answering late, or a switch that Showdown itself refuses. Each act holds the choice Showdown
// takes and the game's pick that leads to it. Pure: loaded with gen5-live-battle.ts through Vite's
// module runner.
import type { Protocol } from '@pkmn/protocol'
import type { PRNG } from '@pkmn/sim'

import { foreignMove, moveNum } from '../src/gen5/live-round.ts'
import type { Menu } from '../src/gen5/menu.ts'
import { answerTo, type PlayerPick } from '../src/live/answer.ts'
import type { GamePick } from './gen5-live-keys.ts'

/** Every scene the live run must show. */
export const SCENES = [
  'firstClose',
  'close',
  'refused',
  'late',
  'showdown',
  'move',
  'switch',
  'hiddenPower',
  'fainted',
  'uturn',
  'farNoMove',
  'winner',
] as const

/** The scenes of the run with two alike and a Zoroark on the player's team (#199): the scenes
 * above, two members of one species sent in, the disguise and its end. */
export const ALIKE_SCENES = [...SCENES, 'alike', 'disguise', 'disguiseEnd'] as const

export type Scene = (typeof ALIKE_SCENES)[number]

/** One answer a request takes: the choice without its request ID, and the game's pick. */
export interface Option {
  readonly choice: string
  readonly game: GamePick
  /** The move's ID in the request, for a move. */
  readonly id?: string | undefined
}

export type Act =
  | { readonly kind: 'pick'; readonly menu: Menu; readonly option: Option }
  | {
      readonly kind: 'refused'
      readonly menu: Menu
      readonly first: GamePick
      readonly option: Option
    }
  | { readonly kind: 'close'; readonly option: Option }
  | {
      readonly kind: 'late'
      readonly menu: Menu
      readonly option: Option
      readonly instead: Option
    }
  | { readonly kind: 'showdown'; readonly menu: Menu; readonly option: Option }

/** What the acts read of the battle: the scenes planned so far, the turn, and the seeded
 * chance. */
export interface ActState {
  readonly planned: Set<Scene>
  readonly turn: number
  readonly prng: PRNG
  /** The player's team holds two alike and a Zoroark: the picks lead to the scenes of that. */
  readonly alike?: boolean
}

/** Every pick a player can make in a single: the four moves and the six party slots. */
const PICKS: readonly PlayerPick[] = [0, 1, 2, 3, 4, 5].flatMap((slot): PlayerPick[] =>
  slot < 4
    ? [
        { kind: 'move', slot },
        { kind: 'switch', slot },
      ]
    : [{ kind: 'switch', slot }],
)

/** The own moves of the Pokémon at `at` by number, in the order the game holds them. */
const knownOf = (request: Protocol.Request, at = 0) =>
  (request.side?.pokemon[at]?.moves ?? []).map((id) => moveNum(id))

/** Whether the Pokémon at `at` must use a move it does not know, such as the recharge after Hyper
 * Beam. */
const mustUseForeign = (request: Protocol.Request, at = 0) =>
  request.requestType === 'move' && foreignMove(request, at)

/** The game's pick that leads to `pick` of the Pokémon at `at` (the front of a single): a move by
 * its place in its own list, the first one for a move it does not know, which any move answers. */
export function gameOf(request: Protocol.Request, pick: PlayerPick, at = 0): GamePick {
  if (pick.kind === 'switch') return { kind: 'switch', place: pick.slot }
  if (mustUseForeign(request, at)) return { kind: 'move', place: 0 }
  const id = request.requestType === 'move' ? request.active[at]?.moves[pick.slot]?.id : undefined
  const place = id === undefined ? -1 : knownOf(request, at).indexOf(moveNum(id))
  if (place === -1) throw new Error(`the front's own list lacks move ${String(pick.slot + 1)}`)
  return { kind: 'move', place }
}

/** Every answer `request` takes, each with the game's pick that leads to it. */
export function optionsOf(request: Protocol.Request): Option[] {
  return PICKS.flatMap((pick) => {
    const answer = answerTo(request, pick)
    if (!('choice' in answer)) return []
    const choice = answer.choice.split('|')[0] ?? ''
    const id =
      pick.kind === 'move' && request.requestType === 'move'
        ? request.active[0]?.moves[pick.slot]?.id
        : undefined
    return [{ choice, game: gameOf(request, pick), id }]
  })
}

/** Whether the front must use one move again, as after Outrage: the request lists it alone. */
const lockedOf = (request: Protocol.Request) =>
  request.requestType === 'move' &&
  request.active[0]?.moves.length === 1 &&
  knownOf(request).length > 1 &&
  !mustUseForeign(request)

/** The scene a pick from a menu shows. */
export function sceneOf(menu: Menu, option: Option): Scene {
  if (menu === 'fainted') return 'fainted'
  if (menu === 'midTurn') return 'uturn'
  if (option.id?.startsWith('hiddenpower') === true) return 'hiddenPower'
  return option.game.kind === 'move' ? 'move' : 'switch'
}

/** The move each front uses until its scene came: Hidden Power, U-turn, Outrage. */
const WANTED: readonly { readonly id: string; readonly scene: Scene }[] = [
  { id: 'hiddenpower', scene: 'hiddenPower' },
  { id: 'uturn', scene: 'uturn' },
  { id: 'outrage', scene: 'refused' },
]

/** The species a party member of `request` is, by its details. */
const speciesAt = (request: Protocol.Request, slot: number) =>
  request.side?.pokemon[slot]?.details.split(',')[0] ?? ''

/** The scene a switch to the party member at `slot` shows in the run with two alike and a Zoroark:
 * Zoroark's disguise, or the second of two alike, one of which stood in the field or fainted. */
function alikeScene(request: Protocol.Request, slot: number): Scene | undefined {
  const party = request.side?.pokemon ?? []
  if (speciesAt(request, slot) === 'Zoroark') return 'disguise'
  const twin = party.some(
    (mon, other) =>
      other !== slot &&
      (mon.active === true || mon.fainted === true) &&
      speciesAt(request, other) === speciesAt(request, slot),
  )
  return twin && party[slot]?.active !== true ? 'alike' : undefined
}

/** A switch the run with two alike and a Zoroark steers to, while a foe does not trap the front. */
function alikeSwitch(request: Protocol.Request, options: readonly Option[], state: ActState) {
  const trapped = request.requestType === 'move' && request.active[0]?.maybeTrapped === true
  if (state.alike !== true || trapped) return undefined
  for (const option of options) {
    const scene = option.game.kind === 'switch' ? alikeScene(request, option.game.place) : undefined
    if (scene === undefined || state.planned.has(scene)) continue
    state.planned.add(scene)
    return option
  }
  return undefined
}

/** A pick by the seed: a wanted move first, else a move four times in five, else a switch;
 * no switch while a foe may trap the front, which only the showdown act tries. */
function seeded(request: Protocol.Request, options: readonly Option[], state: ActState): Option {
  const moves = options.filter(({ game }) => game.kind === 'move')
  const wanted = WANTED.filter(({ scene }) => !state.planned.has(scene)).flatMap(({ id }) =>
    moves.filter((option) => option.id?.startsWith(id) === true),
  )
  if (wanted[0] !== undefined) return wanted[0]
  const trap = request.requestType === 'move' && request.active[0]?.maybeTrapped === true
  const switches = trap ? [] : options.filter(({ game }) => game.kind === 'switch')
  const pool =
    moves.length > 0 && (switches.length === 0 || state.prng.randomChance(4, 5)) ? moves : switches
  return state.prng.sample(pool)
}

/** The pick refused first while the front must use one move again: another of its moves. */
function lockedAct(request: Protocol.MoveRequest, option: Option): Act | undefined {
  if (!lockedOf(request)) return undefined
  const lockedNum = moveNum(request.active[0]?.moves[0]?.id ?? '')
  const first = knownOf(request).findIndex((num) => num !== lockedNum)
  return { kind: 'refused', menu: 'turn', first: { kind: 'move', place: first }, option }
}

/** A switch while a foe may trap the front, which Showdown refuses once it tries. */
function trapAct(request: Protocol.MoveRequest, options: readonly Option[]): Act | undefined {
  const option = options.find(({ game }) => game.kind === 'switch')
  if (request.active[0]?.maybeTrapped !== true || option === undefined) return undefined
  return { kind: 'showdown', menu: 'turn', option }
}

/** The add-on's late answer: the page's pick, and the other choice the Showdown tab sent. */
function lateAct(options: readonly Option[], option: Option): Act | undefined {
  const instead = options.find(({ choice }) => choice !== option.choice)
  return instead && { kind: 'late', menu: 'turn', option, instead }
}

/** The act at a turn's menu: the scenes in their order, then a seeded pick. */
function turnAct(request: Protocol.MoveRequest, options: Option[], state: ActState): Act {
  const { planned, turn } = state
  const option = alikeSwitch(request, options, state) ?? seeded(request, options, state)
  const tries: readonly [boolean, () => Act | undefined][] = [
    [!planned.has('firstClose'), () => ({ kind: 'close', option })],
    [!planned.has('refused'), () => lockedAct(request, option)],
    [!planned.has('showdown'), () => trapAct(request, options)],
    [!planned.has('late') && turn >= 3, () => lateAct(options, option)],
    [!planned.has('close') && turn >= 6, () => ({ kind: 'close', option })],
  ]
  for (const [due, act] of tries) {
    const found = due ? act() : undefined
    if (found !== undefined) return found
  }
  return { kind: 'pick', menu: 'turn', option }
}

/** The scenes an act plans; Showdown's refusal counts once the simulator refused. */
function plannedOf(act: Act, planned: ReadonlySet<Scene>): Scene[] {
  if (act.kind === 'close') return [planned.has('firstClose') ? 'close' : 'firstClose']
  if (act.kind === 'pick') return [sceneOf(act.menu, act.option)]
  if (act.kind === 'showdown') return []
  return [act.kind, sceneOf(act.menu, act.option)]
}

/** What the player does at `request`, whose menu is `menu`; records the scenes it plans. */
export function actFor(request: Protocol.Request, menu: Menu, state: ActState): Act {
  const options = optionsOf(request)
  if (options.length === 0) throw new Error(`request ${String(request.rqid)} takes no answer`)
  const act: Act =
    request.requestType === 'move'
      ? turnAct(request, options, state)
      : { kind: 'pick', menu, option: state.prng.sample(options) }
  for (const scene of plannedOf(act, state.planned)) state.planned.add(scene)
  return act
}

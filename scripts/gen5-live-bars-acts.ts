// What both players do in the live run of the barred moves (#226, `--bars`), one step a turn. A far
// Blissey with Prankster brings Gravity, Heal Block, Disable and Torment, each before the near
// Blissey moves, so that the move it picks is stopped in the turn the bar lands. A Clefable with one
// move meets Torment, so that the game picks Struggle by itself. A far Snorlax with Prankster seals
// with Imprison, on a move the log then shows and on one it never shows, and brings Torment onto a
// Dragonite that is locked into Outrage. Each act holds the picks the game must refuse, or Showdown,
// and the pick that goes out. Pure: loaded with gen5-live-bars-battle.ts through Vite's module
// runner.
import type { Protocol } from '@pkmn/protocol'

import { moveNum } from '../src/gen5/live-round.ts'
import { gen5, gen5Move } from '../src/gen5/backend/names.ts'
import { answerTo, type PlayerPick } from '../src/live/answer.ts'
import type { Option } from './gen5-live-acts.ts'
import type { GamePick } from './gen5-live-keys.ts'

/** Every scene the run must show, in the order the battle brings them: the four lines of a move
 * that is barred in the turn (`…Cant`), the game's refusal of each barred move, a move free again
 * once Disable ended, the game's own Struggle, Showdown's refusal of a sealed move the log never
 * showed, and the move of a lock that the game bars. */
export const BARS_SCENES = [
  'gravityCant',
  'gravity',
  'healBlockCant',
  'healBlock',
  'disableCant',
  'disable',
  'torment',
  'disableEnd',
  'struggle',
  'sealedCant',
  'sealed',
  'unknownImprison',
  'locked',
] as const

export type BarsScene = (typeof BARS_SCENES)[number]

/** Which of the bars that end by themselves hold the near front, as the simulator has them. */
export interface Held {
  readonly disable: boolean
}

/** A pick that is refused: as Showdown counts it (`choice`, without its request ID), as the game's
 * menu takes it, the move's name, who refuses it, and the scene it shows. */
export interface Refusal {
  readonly by: 'game' | 'showdown'
  readonly choice: string
  readonly game: GamePick
  readonly move: string
  readonly scene: BarsScene
}

/** One decision of the near player: the picks refused first, the pick that goes out, whether the
 * game makes it by itself (Struggle), the scene its going out shows, and the line of a barred move
 * the turn's log must hold. */
export interface BarsAct {
  readonly menu: 'turn'
  readonly refusals: readonly Refusal[]
  readonly option: Option
  readonly struggle: boolean
  /** The move the player picks in the game, where it differs from the choice's own (a lock). */
  readonly picked: string
  readonly scene?: BarsScene
  readonly cant?: { readonly scene: BarsScene; readonly line: string }
}

/** A turn of the run: the far player's pick (a move of its front by name, or `switch n`), the near
 * player's, which is a move by name, `switch:<species>`, `struggle` or `free` for the first move
 * that is not barred, the picks refused first, and the step's scene and line. `while` keeps the
 * step for as long as it holds. */
export interface Step {
  readonly far: string
  readonly near: string
  readonly refuse?: readonly (readonly [string, BarsScene, 'showdown'?])[]
  readonly scene?: BarsScene
  readonly cant?: BarsAct['cant']
  readonly while?: (held: Held) => boolean
}

const SPLASH = 'Splash'
const HEAL = 'Soft-Boiled'
const TOSS = 'Seismic Toss'
const CALM = 'Calm Mind'
const cant = (scene: BarsScene, cause: string, move: string): BarsAct['cant'] => ({
  scene,
  line: `|cant|p1a: Blissey|${cause}|${move}`,
})

export const STEPS: readonly Step[] = [
  { far: 'Gravity', near: SPLASH, cant: cant('gravityCant', 'move: Gravity', SPLASH) },
  {
    far: 'Heal Block',
    near: HEAL,
    refuse: [[SPLASH, 'gravity']],
    cant: cant('healBlockCant', 'move: Heal Block', HEAL),
  },
  { far: 'Gravity', near: TOSS, refuse: [[HEAL, 'healBlock']] },
  { far: 'Disable', near: TOSS, cant: cant('disableCant', 'Disable', TOSS) },
  { far: 'Torment', near: CALM, refuse: [[TOSS, 'disable']] },
  { far: 'Torment', near: SPLASH, refuse: [[CALM, 'torment']] },
  { far: 'Torment', near: 'free', while: (held) => held.disable },
  { far: 'Torment', near: TOSS, scene: 'disableEnd' },
  { far: 'Torment', near: 'switch:Clefable' },
  { far: 'Torment', near: TOSS },
  { far: 'Torment', near: 'struggle', scene: 'struggle' },
  { far: 'switch 2', near: 'switch:Blissey' },
  { far: 'Imprison', near: TOSS, cant: cant('sealedCant', 'move: Imprison', TOSS) },
  {
    far: 'Imprison',
    near: CALM,
    refuse: [
      [TOSS, 'sealed'],
      [HEAL, 'unknownImprison', 'showdown'],
    ],
  },
  { far: 'Torment', near: 'switch:Dragonite' },
  { far: 'Imprison', near: 'Outrage' },
  { far: 'Imprison', near: 'Earthquake', scene: 'locked' },
  { far: 'Imprison', near: 'free' },
]

/** The place of `name` in the front's own list, which the game's menu shows. */
export function ownPlace(request: Protocol.MoveRequest, name: string): number {
  const known = request.side.pokemon[0]?.moves ?? []
  const place = known.findIndex((id) => moveNum(id) === gen5Move(name))
  if (place === -1) throw new Error(`the front does not know ${name}`)
  return place
}

/** The place of `name` in the request's list, or -1 where it lists no such move. */
export const listedPlace = (request: Protocol.MoveRequest, name: string) =>
  (request.active[0]?.moves ?? []).findIndex((move) => moveNum(move.id) === gen5Move(name))

const choiceOf = (request: Protocol.MoveRequest, pick: PlayerPick): string => {
  const answer = answerTo(request, pick)
  if (!('choice' in answer)) throw new Error(`Showdown's request refuses it: ${answer.reason}`)
  return answer.choice.split('|')[0] ?? ''
}

function refusalOf(
  request: Protocol.MoveRequest,
  [move, scene, showdown]: NonNullable<Step['refuse']>[number],
): Refusal {
  const slot = listedPlace(request, move)
  if (slot === -1) throw new Error(`the request lists no ${move}`)
  return {
    by: showdown ?? 'game',
    choice: `move ${String(slot + 1)}`,
    game: { kind: 'move', place: ownPlace(request, move) },
    move,
    scene,
  }
}

/** The first move in the request's list that is not barred. */
function freeMove(request: Protocol.MoveRequest): string {
  const free = request.active[0]?.moves.find((move) => !('disabled' in move && move.disabled))
  if (free === undefined) throw new Error('every move is barred')
  const name = gen5.moves.get(free.id)?.name
  if (name === undefined) throw new Error(`no Gen 5 move ${free.id}`)
  return name
}

/** The game's pick and Showdown's choice for the step's near player. */
export function optionOf(request: Protocol.MoveRequest, near: string): Option {
  if (near.startsWith('switch:')) {
    const species = near.slice('switch:'.length)
    const slot = request.side.pokemon.findIndex((mon) => mon.speciesForme === species)
    const choice = choiceOf(request, { kind: 'switch', slot })
    return { choice, game: { kind: 'switch', place: slot } }
  }
  // Struggle and a lock: the request lists one move, and the game's pick stands for it.
  if (near === 'struggle') return { choice: 'move 1', game: { kind: 'move', place: 0 } }
  const name = near === 'free' ? freeMove(request) : near
  const slot = listedPlace(request, name)
  const game: GamePick = { kind: 'move', place: ownPlace(request, name) }
  const locked = slot === -1 && request.active[0]?.moves.length === 1
  const choice = locked ? 'move 1' : choiceOf(request, { kind: 'move', slot })
  return { choice, game, id: name }
}

/** What the near player does at `request` in `step`. */
export function barsAct(request: Protocol.MoveRequest, step: Step): BarsAct {
  const option = optionOf(request, step.near)
  return {
    menu: 'turn',
    refusals: (step.refuse ?? []).map((refused) => refusalOf(request, refused)),
    option,
    struggle: step.near === 'struggle',
    picked: step.near === 'struggle' ? 'Struggle' : (option.id ?? step.near),
    ...(step.scene && { scene: step.scene }),
    ...(step.cant && { cant: step.cant }),
  }
}

// What both players do in the live run of copied moves and the Choice lock (#241, `--transform`), one
// step a turn. A near Ditto leads with Imposter and copies a far Blissey with Prankster, which brings
// Taunt, Disable and Torment; a far Snorlax with Prankster brings Encore. A near Mew with a Choice
// Scarf uses Transform, is locked into a copied move, leaves and comes back with its own moves. A near
// Blissey mimics Recover and loses it as it leaves. At the end Ditto comes in again, and no block of
// the page's plays that Imposter: it keeps its own picture, and the list names the line. Each act holds the picks the game must refuse and
// the pick that goes out. Pure: loaded with gen5-live-transform-battle.ts through Vite's module runner.
import type { Protocol } from '@pkmn/protocol'

import type { Option } from './gen5-live-acts.ts'
import { listedPlace, optionOf, ownPlace } from './gen5-live-bars-acts.ts'
import type { GamePick } from './gen5-live-keys.ts'

/** Every scene the run must show: the copy of the leading Ditto, the refusal of a copied move under
 * each of the four seals, Mew's own Transform, the Choice lock at two menus in a row, Mew's own moves
 * once it left, the mimicked move and its end, the copy of a Ditto that comes in again, and the line
 * of that Imposter in the list beside the game. */
export const TRANSFORM_SCENES = [
  'imposterLead',
  'taunt',
  'encore',
  'disable',
  'torment',
  'transform',
  'choice',
  'choiceStill',
  'choiceEnd',
  'ownAgain',
  'mimic',
  'mimicEnd',
  'imposterSwitch',
  'list',
] as const

export type TransformScene = (typeof TRANSFORM_SCENES)[number]

/** What holds the near front by the simulator, of the bars that end by themselves. */
export interface Holding {
  readonly taunt: boolean
  readonly encore: boolean
}

/** A turn of the run: the far player's pick (a move of its front by name, or `switch n`), the near
 * player's (a move by name, or `switch:<species>`), the picks the game must refuse first, and the
 * scenes that the menu and its pick show. `while` keeps the step for as long as it holds. */
export interface Step {
  readonly far: string
  readonly near: string
  readonly refuse?: readonly (readonly [string, TransformScene])[]
  readonly scenes?: readonly TransformScene[]
  readonly while?: (holding: Holding) => boolean
}

const TOSS = 'Seismic Toss'

export const STEPS: readonly Step[] = [
  { far: 'Taunt', near: TOSS, scenes: ['imposterLead'] },
  { far: 'Taunt', near: TOSS, refuse: [['Torment', 'taunt']] },
  { far: 'Taunt', near: TOSS, while: (holding) => holding.taunt },
  { far: 'switch 2', near: 'Disable' },
  { far: 'Encore', near: 'Disable' },
  { far: 'Soft-Boiled', near: 'Disable', refuse: [['Torment', 'encore']] },
  { far: 'Soft-Boiled', near: 'Disable', while: (holding) => holding.encore },
  { far: 'switch 2', near: TOSS },
  { far: 'Disable', near: 'Torment' },
  { far: 'Torment', near: 'Taunt', refuse: [[TOSS, 'disable']] },
  { far: TOSS, near: 'Torment', refuse: [['Taunt', 'torment']] },
  { far: 'switch 2', near: 'switch:Mew' },
  { far: 'Soft-Boiled', near: 'Transform' },
  { far: 'Recover', near: 'Soft-Boiled', scenes: ['transform'] },
  { far: 'Soft-Boiled', near: 'Soft-Boiled', refuse: [[TOSS, 'choice']] },
  { far: 'Recover', near: 'Soft-Boiled', refuse: [['Recover', 'choiceStill']] },
  { far: 'Soft-Boiled', near: 'switch:Blissey' },
  { far: 'Recover', near: 'Mimic' },
  { far: 'Soft-Boiled', near: 'Recover', scenes: ['mimic'] },
  { far: 'Recover', near: 'switch:Mew' },
  { far: 'Soft-Boiled', near: 'Splash', scenes: ['choiceEnd', 'ownAgain'] },
  { far: 'Recover', near: 'switch:Blissey' },
  { far: 'Soft-Boiled', near: 'Splash', scenes: ['mimicEnd'] },
  { far: 'Recover', near: 'switch:Ditto' },
  { far: 'Soft-Boiled', near: 'Recover', scenes: ['imposterSwitch'] },
]

/** A pick that the game must refuse: the game's pick, the move's name and the scene it shows. */
export interface Refusal {
  readonly game: GamePick
  readonly move: string
  readonly scene: TransformScene
}

/** One decision of the near player: the picks refused first, the pick that goes out and its move or
 * switch by name, and the scenes it shows. */
export interface TransformAct {
  readonly refusals: readonly Refusal[]
  readonly option: Option
  readonly picked: string
  readonly scenes: readonly TransformScene[]
}

function refusalOf(
  request: Protocol.MoveRequest,
  [move, scene]: NonNullable<Step['refuse']>[number],
): Refusal {
  const slot = listedPlace(request, move)
  const listed = request.active[0]?.moves[slot]
  if (listed === undefined || !('disabled' in listed) || !listed.disabled) {
    throw new Error(`Showdown's request leaves ${move} open, or does not list it`)
  }
  return { game: { kind: 'move', place: ownPlace(request, move) }, move, scene }
}

/** What the near player does at `request` in `step`. */
export function transformAct(request: Protocol.MoveRequest, step: Step): TransformAct {
  return {
    refusals: (step.refuse ?? []).map((refused) => refusalOf(request, refused)),
    option: optionOf(request, step.near),
    picked: step.near,
    scenes: step.scenes ?? [],
  }
}

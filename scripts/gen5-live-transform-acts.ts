// What both players do in the live run of copied moves and the Choice lock (#241, #262,
// `--transform`), one step a turn. A near Ditto leads with Imposter and copies a far Blissey with
// Prankster, which brings Taunt, Disable and Torment; a far Snorlax with Prankster brings Encore and
// Magic Room. A near Mew with a Choice Scarf uses Transform, is locked into a copied move, leaves and
// comes back with its own moves, is locked into Splash over Magic Room, and runs out of Splash. A
// near Blissey mimics Recover and loses it as it leaves; Black 2 plays no Mimic, so the list beside
// the game names its line. Ditto comes in again and takes its target's picture. A far Ditto then
// copies the near front, and the near Ditto that comes in against it keeps its own. The page gets no
// Team Preview request, as one that joins the battle late. Each act holds the picks the game must
// refuse and the pick that goes out. Pure: loaded with gen5-live-transform-battle.ts through Vite's
// module runner.
import type { Protocol } from '@pkmn/protocol'

import type { Option } from './gen5-live-acts.ts'
import { listedPlace, optionOf, ownPlace } from './gen5-live-bars-acts.ts'
import type { GamePick } from './gen5-live-keys.ts'

/** Every scene the run must show: the copy of the leading Ditto, the refusal of a copied move under
 * each of the four seals, Mew's own Transform, the Choice lock at two menus in a row, Mew's own moves
 * once it left, the mimicked move and its end, the copy of a Ditto that comes in again, the row of
 * Mimic's copy in the list beside the game, Ditto's own moves in the party, the other moves open
 * under Magic Room, the lock after it, the game's Struggle with the locked move out of PP, the far
 * Ditto's copy and the near Ditto's own picture against it. */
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
  'dittoParty',
  'roomOpen',
  'choiceRoom',
  'struggle',
  'farTransform',
  'dittoOwn',
] as const

export type TransformScene = (typeof TRANSFORM_SCENES)[number]

/** What holds the near front by the simulator, of the bars that end by themselves. */
export interface Holding {
  readonly taunt: boolean
  readonly encore: boolean
}

/** A turn of the run: the far player's pick (a move of its front by name, or `switch n`), the near
 * player's (a move by name, or `switch:<species>`), the picks the game must refuse first, and the
 * scenes that the menu and its pick show. `while` keeps the step for as long as it holds. `film`
 * names the frames of the round that the pick starts, up to the next menu. `words` names two
 * refusals and the scene that their frames meet where their words differ (`--taunt`). */
export interface Step<Scene extends string = string> {
  readonly far: string
  readonly near: string
  readonly refuse?: readonly (readonly [string, Scene])[]
  readonly scenes?: readonly Scene[]
  readonly words?: readonly [first: Scene, second: Scene, scene: Scene]
  readonly while?: (holding: Holding) => boolean
  readonly film?: string
}

const TOSS = 'Seismic Toss'

export const STEPS: readonly Step<TransformScene>[] = [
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
  { far: 'Soft-Boiled', near: 'Transform', scenes: ['dittoParty'], film: 'mewTransform' },
  { far: 'Recover', near: 'Soft-Boiled', scenes: ['transform'] },
  { far: 'Soft-Boiled', near: 'Soft-Boiled', refuse: [['Magic Room', 'choice']] },
  { far: 'Recover', near: 'Soft-Boiled', refuse: [['Recover', 'choiceStill']] },
  { far: 'Soft-Boiled', near: 'switch:Blissey' },
  { far: 'Recover', near: 'Mimic' },
  { far: 'Soft-Boiled', near: 'Recover', scenes: ['mimic'] },
  { far: 'Recover', near: 'switch:Mew' },
  { far: 'Soft-Boiled', near: 'Splash', scenes: ['choiceEnd', 'ownAgain'] },
  // Magic Room moves last, so the lock still holds at its menu. A second one ends the room.
  { far: 'Magic Room', near: 'Splash' },
  { far: 'Magic Room', near: 'Soft-Boiled', scenes: ['roomOpen'] },
  { far: 'Soft-Boiled', near: 'Splash', refuse: [['Soft-Boiled', 'choiceRoom']] },
  { far: 'Recover', near: 'struggle', scenes: ['struggle'] },
  { far: 'Recover', near: 'switch:Blissey' },
  { far: 'Soft-Boiled', near: 'Splash', scenes: ['mimicEnd'] },
  { far: 'Recover', near: 'switch:Ditto', film: 'dittoImposter' },
  { far: 'Soft-Boiled', near: 'Recover', scenes: ['imposterSwitch'] },
  { far: 'Soft-Boiled', near: 'switch:Blissey' },
  { far: 'switch 3', near: 'Splash', film: 'farImposter' },
  { far: 'Splash', near: 'switch:Ditto', scenes: ['farTransform'], film: 'dittoBack' },
  { far: 'Splash', near: 'Transform', scenes: ['dittoOwn'] },
]

/** A pick that the game must refuse: the game's pick, the move's name and the scene it shows. */
export interface Refusal {
  readonly game: GamePick
  readonly move: string
  readonly scene: string
}

/** One decision of the near player: the picks refused first, the pick that goes out and its move or
 * switch by name, and the scenes it shows. */
export interface TransformAct {
  readonly refusals: readonly Refusal[]
  readonly option: Option
  readonly picked: string
  readonly scenes: readonly string[]
  readonly film?: string | undefined
  readonly words?: Step['words'] | undefined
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
    film: step.film,
    words: step.words,
  }
}

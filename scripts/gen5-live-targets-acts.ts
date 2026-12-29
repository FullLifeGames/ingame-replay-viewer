// What the near player does in the live run of the targets (#230, `--targets`), one step a turn:
// the picks of both Pokémon, so that Me First and a Ghost's Curse each open the target screen and
// aim at both foes, and one menu at which the run taps RUN, which Black 2 refuses. Four more turns
// (#272) bring Transform's picture in a double and the pop-up of a foe's ability twice: the Mew
// uses Transform as a foe's Ditto comes in, the Ditto leaves and comes back, and the Mew picks its
// copied moves. Pure: loaded with gen5-live-targets-battle.ts through Vite's module runner.
import type { Protocol } from '@pkmn/protocol'

import type { DoubleOption } from './gen5-live-double.ts'
import { doubleOptions } from './gen5-live-double-game.ts'

/** Every scene the run must show: the game's refusal of RUN, the target screens of Me First and of
 * Curse, each met once the page handed out the pick, the Ditto's pop-up as it first comes in, the
 * two pictures of Transform at a menu, the Mew's copied moves in the menu, and the pop-up again,
 * with its ability, as the Ditto comes back. */
export const TARGETS_SCENES = [
  'runRefused',
  'meFirst',
  'curse',
  'firstPopup',
  'twoPictures',
  'copiedMenu',
  'secondPopup',
] as const

export type TargetsScene = (typeof TARGETS_SCENES)[number]

/** The scenes of a film of the round that a turn's picks start. */
export type PopupScene = 'firstPopup' | 'secondPopup'

/** A turn of the run: the near player's choice as Showdown takes it, the far player's, the scenes
 * the near picks show, whether the run taps RUN before them, and the pop-up of the round that the
 * run films. */
export interface Step {
  readonly near: string
  readonly far: string
  readonly scenes: readonly TargetsScene[]
  readonly tapRun?: boolean
  readonly popup?: PopupScene
}

/** Both foes strike the Dusclops, a Ghost, with moves of the Normal and Fighting types, so that no
 * near Pokémon takes damage and no turn ends in a party list. */
const FAR = 'move 1 2, move 1 2'

export const STEPS: readonly Step[] = [
  { near: 'move 1 2, move 1 1', far: FAR, scenes: ['meFirst', 'curse'] },
  { near: 'move 1 1, move 2 2', far: FAR, scenes: ['meFirst'], tapRun: true },
  { near: 'move 1 2, move 1 2', far: FAR, scenes: ['meFirst', 'curse'] },
  { near: 'move 1 2, move 3', far: FAR, scenes: ['meFirst'] },
  // The Mew transforms onto the right foe as the Ditto comes in on the left.
  { near: 'move 4 2, move 3', far: 'switch 3, switch 4', scenes: [], popup: 'firstPopup' },
  { near: 'move 2, move 2 2', far: 'switch 3, move 2', scenes: [] },
  { near: 'move 1 2, move 3', far: 'switch 3, move 2', scenes: [], popup: 'secondPopup' },
  { near: 'move 1 2, move 3', far: 'move 3, move 2', scenes: [] },
]

/** One decision of the near player at a turn's menu. */
export interface TargetsAct {
  readonly kind: 'pick'
  readonly menu: 'turn'
  readonly option: DoubleOption
  readonly scenes: readonly TargetsScene[]
  readonly tapRun: boolean
  readonly popup?: PopupScene | undefined
}

/** What the near player does at `request` in `step`. */
export function targetsAct(request: Protocol.Request, step: Step): TargetsAct {
  const option = doubleOptions(request).find(({ choice }) => choice === step.near)
  if (option === undefined) throw new Error(`the request takes no ${step.near}`)
  const tapRun = step.tapRun === true
  return { kind: 'pick', menu: 'turn', option, scenes: step.scenes, tapRun, popup: step.popup }
}

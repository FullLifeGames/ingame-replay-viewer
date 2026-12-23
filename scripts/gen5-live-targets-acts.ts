// What the near player does in the live run of the targets (#230, `--targets`), one step a turn:
// the picks of both Pokémon, so that Me First and a Ghost's Curse each open the target screen and
// aim at both foes, and one menu at which the run taps RUN and declines its question. Pure: loaded
// with gen5-live-targets-battle.ts through Vite's module runner.
import type { Protocol } from '@pkmn/protocol'

import type { DoubleOption } from './gen5-live-double.ts'
import { doubleOptions } from './gen5-live-double-game.ts'

/** Every scene the run must show: the question behind RUN, and the target screens of Me First and
 * of Curse, each met once the page handed out the pick. */
export const TARGETS_SCENES = ['runQuestion', 'meFirst', 'curse'] as const

export type TargetsScene = (typeof TARGETS_SCENES)[number]

/** A turn of the run: the near player's choice as Showdown takes it, the far player's, the scenes
 * the near picks show, and whether the run taps RUN before them. */
export interface Step {
  readonly near: string
  readonly far: string
  readonly scenes: readonly TargetsScene[]
  readonly askRun?: boolean
}

/** Both foes strike the Dusclops, a Ghost, with moves of the Normal and Fighting types, so that no
 * near Pokémon takes damage and no turn ends in a party list. */
const FAR = 'move 1 2, move 1 2'

export const STEPS: readonly Step[] = [
  { near: 'move 1 2, move 1 1', far: FAR, scenes: ['meFirst', 'curse'] },
  { near: 'move 1 1, move 2 2', far: FAR, scenes: ['meFirst'], askRun: true },
  { near: 'move 1 2, move 1 2', far: FAR, scenes: ['meFirst', 'curse'] },
  { near: 'move 1 2, move 3', far: FAR, scenes: ['meFirst'] },
]

/** One decision of the near player at a turn's menu. */
export interface TargetsAct {
  readonly kind: 'pick'
  readonly menu: 'turn'
  readonly option: DoubleOption
  readonly scenes: readonly TargetsScene[]
  readonly askRun: boolean
}

/** What the near player does at `request` in `step`. */
export function targetsAct(request: Protocol.Request, step: Step): TargetsAct {
  const option = doubleOptions(request).find(({ choice }) => choice === step.near)
  if (option === undefined) throw new Error(`the request takes no ${step.near}`)
  const askRun = step.askRun === true
  return { kind: 'pick', menu: 'turn', option, scenes: step.scenes, askRun }
}

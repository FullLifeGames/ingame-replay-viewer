// The binding moves as the log and the game name them (#162, #202): the line that starts the hold,
// and the event that sets it and the one that ends it. residual.ts writes their sequences, and
// traps.ts lets the hold go with its binder.
import type { ScriptEvent } from '../../script/events.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { effectId, gen5Move } from './names.ts'

/** The binding moves, by @pkmn's Gen 5 move ID, with HandlerBindTextSet's line for each. The
 * generator holds the list to the moves that handler serves (scripts/gen5-hand-lists.ts). */
export const BINDING_MOVES: Readonly<Record<string, typeof LINES.wrapped>> = {
  wrap: LINES.wrapped,
  bind: LINES.squeezed,
  firespin: LINES.trappedInFire,
  clamp: LINES.clamped,
  sandtomb: LINES.trappedBySand,
  magmastorm: LINES.trappedBySwirling,
  whirlpool: LINES.trappedInVortex,
}

/** The binding move a cause or an effect names, with its number and its start line. */
export function bindingMove(name: string | undefined) {
  const id = effectId('move', name)
  const start = id === undefined ? undefined : BINDING_MOVES[id]
  return name === undefined || start === undefined
    ? undefined
    : { name, num: gen5Move(name), start }
}

/** The binding move whose hold `event` sets (`-activate|…|move: Wrap`), or undefined. */
export const boundBy = (event: ScriptEvent) =>
  event.kind === 'effectStart' && event.effect.kind === 'move'
    ? bindingMove(event.effect.name)
    : undefined

/** The binding move whose hold `event` ends (`-end|…|Wrap|[partiallytrapped]`), or undefined. */
export const freedOf = (event: ScriptEvent) =>
  event.kind === 'effectEnd' && event.effect.kind === undefined
    ? bindingMove(event.effect.name)
    : undefined

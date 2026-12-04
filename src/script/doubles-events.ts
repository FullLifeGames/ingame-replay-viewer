// The battle script's events for the lines that only a double logs (#157): allies that change
// places and Pledge moves that combine. `events.ts` gathers them into `ScriptEvent`.

import type { Effect, PlacedRef } from './types'

/** `who` and its `ally` change places (Ally Switch); each carries the position it leaves. */
export interface SwapEvent {
  readonly kind: 'swap'
  readonly line: number
  readonly who: PlacedRef
  readonly ally: PlacedRef
  readonly cause?: Effect
}

/** `who` holds its Pledge move back until `ally` combines its own with it. */
export interface WaitingEvent {
  readonly kind: 'waiting'
  readonly line: number
  readonly who: PlacedRef
  readonly ally: PlacedRef
}

/** Two allies' Pledge moves become one; the line names no Pokémon. */
export interface CombineEvent {
  readonly kind: 'combine'
  readonly line: number
}

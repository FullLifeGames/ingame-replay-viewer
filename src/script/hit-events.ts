// The battle script's events of a hit's modifiers that no hit absorbed, and the effectiveness a
// hit takes from them (`hits.ts`). `events.ts` gathers them into `ScriptEvent`.

import type { PlacedRef } from './types'

/** `super` for a super effective hit, `resisted` for a not very effective one. */
export type Effectiveness = 'super' | 'resisted'

/**
 * Champions' tier of an effectiveness line (#168): 2 for four times or a quarter as effective. A
 * tier 1 line, twice or half, carries none, as every line of earlier formats.
 */
export type EffectivenessTier = 2

/** A critical hit that no hit absorbed. */
export interface CritEvent {
  readonly kind: 'crit'
  readonly line: number
  readonly who: PlacedRef
}

/** An effectiveness line that no hit absorbed. */
export interface EffectivenessEvent {
  readonly kind: 'effectiveness'
  readonly line: number
  readonly who: PlacedRef
  readonly effectiveness: Effectiveness
  readonly tier?: EffectivenessTier
}

/** Showdown's `-hitcount` after a multi-hit move's last hit; `who` is the move's target. */
export interface HitCountEvent {
  readonly kind: 'hitCount'
  readonly line: number
  readonly who: PlacedRef
  readonly hits: number
}

// The battle script's events for the field: weather, the conditions on one side, the conditions
// on the whole field such as a terrain, and the effects on the whole field. `events.ts` gathers
// them into `ScriptEvent`.

import type { WeatherName } from '@pkmn/client'

import type { Caused } from './events'
import type { Effect, Side } from './types'

export interface WeatherEvent extends Caused {
  readonly kind: 'weather'
  readonly line: number
  readonly weather: WeatherName
  readonly phase: 'start' | 'upkeep' | 'end'
}

/** An entry hazard or another condition on one side of the field. */
export interface SideConditionEvent extends Caused {
  readonly kind: 'sideStart' | 'sideEnd'
  readonly line: number
  readonly side: Side
  readonly condition: Effect
}

export interface FieldActivateEvent {
  readonly kind: 'fieldActivate'
  readonly line: number
  readonly effect: Effect
}

/** A condition on the whole field, such as a terrain, starting or ending. */
export interface FieldConditionEvent extends Caused {
  readonly kind: 'fieldStart' | 'fieldEnd'
  readonly line: number
  readonly condition: Effect
}

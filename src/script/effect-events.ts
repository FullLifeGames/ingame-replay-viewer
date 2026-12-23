// The battle script's events for the effects on one Pokémon, items and abilities. `events.ts`
// holds the other events and the union of them all.

import type { StatusName, TypeName } from '@pkmn/data'

import type { Caused, Hit } from './events'
import type { Effect, HpFraction, PlacedRef } from './types'

export interface EffectStartEvent extends Caused {
  readonly kind: 'effectStart'
  readonly line: number
  readonly who: PlacedRef
  readonly effect: Effect
  /** What the effect names beside it, such as the move Disable disabled. */
  readonly detail?: string
  readonly silent?: true
  /** Confusion that a rampage's end brings (`[fatigue]`: Outrage, Thrash, Petal Dance). */
  readonly fatigue?: true
  /** A status Z-Move's Focus Energy (`[zeffect]`), which the game plays before the move. */
  readonly zEffect?: true
}

/**
 * A Substitute that breaks is a hit. `interrupt` marks a Sky Drop that ends before its hit
 * (`[interrupt]`): Gravity grounded it, its hit turn failed or its user fainted.
 */
export interface EffectEndEvent extends Caused, Hit {
  readonly kind: 'effectEnd'
  readonly line: number
  readonly who: PlacedRef
  readonly effect: Effect
  readonly silent?: true
  readonly interrupt?: true
}

/**
 * A Substitute that takes a hit is one (`[damage]`). Splash's `|-nothing` is one on no Pokémon:
 * the parser reads it as `-activate||move: Splash`, and the game says "But nothing happened!".
 * An item that acts as it is used up carries `[consumed]` (Custap Berry, after its `[eat]`).
 * `source` is the Pokémon of `[of]`, such as the target of Trick. `item` is the item the effect
 * names, such as the one Poltergeist attacks with. `fromItem` marks an ability that Booster Energy
 * started.
 */
export interface EffectActivateEvent extends Hit {
  readonly kind: 'effectActivate'
  readonly line: number
  readonly who?: PlacedRef
  readonly effect: Effect
  readonly source?: PlacedRef
  readonly item?: string
  readonly damage?: true
  readonly consumed?: true
  /** Booster Energy started the ability (`[fromitem]`, Quark Drive and Protosynthesis). */
  readonly fromItem?: true
}

/** `who` turns into a copy of `into`: by the move Transform, or by its cause (Imposter). */
export interface TransformEvent extends Caused {
  readonly kind: 'transform'
  readonly line: number
  readonly who: PlacedRef
  readonly into: PlacedRef
}

/** The scene a lasting change plays, where the game has one of its own (#203). */
export type FormScene = 'primal' | 'ultraBurst' | 'tera'

/**
 * `who` takes the form `species` until it leaves the field (Castform's Forecast); `msg` marks a
 * line the client shows with its message. A `lasting` change keeps the form for good (#171): it
 * stays when the Pokémon leaves and comes back, as Ash-Greninja's and Palafin-Hero's do.
 */
interface FormChangeBase extends Caused {
  readonly kind: 'formChange'
  readonly line: number
  readonly who: PlacedRef
  readonly species: string
  readonly msg?: true
}

/** A change that ends when the Pokémon leaves the field, or a lasting one, which may carry a scene. */
export type FormChangeEvent = FormChangeBase &
  (
    | { readonly lasting?: undefined; readonly scene?: undefined }
    | {
        readonly lasting: true
        /** A Primal Reversion, an Ultra Burst or a Tera forme. */
        readonly scene?: FormScene
      }
  )

/**
 * Illusion's disguise ends (#98, `|replace|`): `who`, the real Pokémon, stands where `replaces`,
 * the disguise, stood, at the HP and status the client copies from it. The line carries neither.
 */
export interface ReplaceEvent {
  readonly kind: 'replace'
  readonly line: number
  readonly who: PlacedRef
  readonly replaces: PlacedRef
  readonly hp: HpFraction
  readonly status?: StatusName
}

/** `who` terastallizes into `type`, the type the log names (#88). */
export interface TerastallizeEvent {
  readonly kind: 'terastallize'
  readonly line: number
  readonly who: PlacedRef
  readonly type: TypeName
}

/**
 * `who` Mega Evolves into `species`, the forme the log names, by `item`, the stone (#125).
 * Rayquaza needs none.
 */
export interface MegaEvolveEvent {
  readonly kind: 'megaEvolve'
  readonly line: number
  readonly who: PlacedRef
  readonly species: string
  readonly item?: string
}

/**
 * `who` gathers its Z-Power before its Z-Move (`-zpower`), or takes a Z-Move through its
 * protection (`-zbroken`) (#131).
 */
export interface ZPowerEvent {
  readonly kind: 'zPower' | 'zBroken'
  readonly line: number
  readonly who: PlacedRef
}

/** An effect that lasts the turn: Protect, Endure, Focus Punch's focus, an ally's Helping Hand. */
export interface SingleTurnEvent {
  readonly kind: 'singleTurn'
  readonly line: number
  readonly who: PlacedRef
  readonly effect: Effect
  /** Whose Helping Hand it is. */
  readonly source?: PlacedRef
  /** A status Z-Move's Follow Me (`[zeffect]`), which the game plays before the move. */
  readonly zEffect?: true
}

/** An effect that lasts until its user's next move: Destiny Bond, Grudge, Rage. */
export interface SingleMoveEvent {
  readonly kind: 'singleMove'
  readonly line: number
  readonly who: PlacedRef
  readonly effect: Effect
}

/** `who` takes the stat stages of `from` (Psych Up). */
export interface CopyBoostEvent extends Caused {
  readonly kind: 'copyBoost'
  readonly line: number
  readonly who: PlacedRef
  readonly from: PlacedRef
}

export interface ItemEvent extends Caused {
  readonly kind: 'item'
  readonly line: number
  readonly who: PlacedRef
  readonly item: string
}

export interface ItemEndEvent extends Caused {
  readonly kind: 'itemEnd'
  readonly line: number
  readonly who: PlacedRef
  readonly item: string
  /** A berry eaten (`[eat]`). */
  readonly eaten?: true
  /** A berry eaten on the line before that weakens the hit after it (`[weaken]`). */
  readonly weakened?: true
  readonly silent?: true
}

export interface AbilityEvent extends Caused {
  readonly kind: 'ability'
  readonly line: number
  readonly who: PlacedRef
  readonly ability: string
  /** What the ability did, such as `boost` for Intimidate. */
  readonly detail?: string
  /**
   * The ability `who` held before the change, where the line names it: Mummy, the ability of
   * `source`, takes its place (#117).
   */
  readonly replaces?: string
  /** A primal weather kept the weather it tried to set out (`[fail]`, #227). */
  readonly fail?: true
}

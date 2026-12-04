// The presentation events of the battle script. Every event starts with `kind`, then `line`:
// the index of the battle log line it came from. Fields a line does not carry stay absent.

import type { StatusName } from '@pkmn/data'

import type { CombineEvent, SwapEvent, WaitingEvent } from './doubles-events'
import type {
  AbilityEvent,
  EffectActivateEvent,
  EffectEndEvent,
  EffectStartEvent,
  FormChangeEvent,
  ItemEndEvent,
  ItemEvent,
  CopyBoostEvent,
  MegaEvolveEvent,
  ReplaceEvent,
  SingleMoveEvent,
  SingleTurnEvent,
  TerastallizeEvent,
  TransformEvent,
  ZPowerEvent,
} from './effect-events'
import type {
  FieldActivateEvent,
  FieldConditionEvent,
  SideConditionEvent,
  WeatherEvent,
} from './field-events'
import type {
  NegativeStatResetEvent,
  StatChangeEvent,
  StatLimitEvent,
  StatResetEvent,
} from './stat-events'
import type { DroppedLine, Effect, HpFraction, PlacedRef, Preview, Side, TeamMember } from './types'

/** What `[from]` and `[of]` name: the effect behind a line and the Pokémon it came from. */
export interface Caused {
  readonly cause?: Effect
  readonly source?: PlacedRef
}

/** `super` for a super effective hit, `resisted` for a not very effective one. */
type Effectiveness = 'super' | 'resisted'

/** A hit takes the critical hit and effectiveness lines before it (plan D1, `hits.ts`). */
export interface Hit {
  readonly crit?: true
  readonly effectiveness?: Effectiveness
  /** The lines of the modifiers this hit absorbed. */
  readonly folded?: readonly number[]
}

interface PlayerEvent {
  readonly kind: 'player'
  readonly line: number
  readonly side: Side
  readonly name: string
  readonly avatar?: string
  readonly rating?: number
}

interface TeamSizeEvent {
  readonly kind: 'teamSize'
  readonly line: number
  readonly side: Side
  readonly size: number
}

interface BattleStartEvent {
  readonly kind: 'battleStart'
  readonly line: number
}

interface TurnEvent {
  readonly kind: 'turn'
  readonly line: number
  readonly number: number
}

interface SwitchInEvent {
  readonly kind: 'switchIn'
  readonly line: number
  readonly who: PlacedRef
  /** The Pokémon it sends back; absent when the slot was empty after a faint. */
  readonly replaces?: PlacedRef
  /** Forced in by a move such as Roar (`|drag|`). */
  readonly dragged: boolean
  /** Baton Pass, from `[from]`. */
  readonly cause?: Effect
  readonly hp: HpFraction
  readonly status?: StatusName
}

interface FaintEvent {
  readonly kind: 'faint'
  readonly line: number
  readonly who: PlacedRef
}

/** A text line of the simulator's own, such as a forfeit. */
interface SimulatorMessageEvent {
  readonly kind: 'message'
  readonly line: number
  readonly text: string
}

interface WinEvent {
  readonly kind: 'win'
  readonly line: number
  /** Absent when the name matches neither player of the intro. */
  readonly side?: Side
  readonly name: string
}

interface TieEvent {
  readonly kind: 'tie'
  readonly line: number
}

interface MoveEvent {
  readonly kind: 'move'
  readonly line: number
  readonly user: PlacedRef
  readonly move: string
  readonly target?: PlacedRef
  /**
   * Whom a spread move hits (`[spread]`), in the log's order; empty when it hits nobody. Absent
   * for a move at one target.
   */
  readonly spread?: readonly PlacedRef[]
  /** The move or effect that called this one, such as Sleep Talk (`[from]`). */
  readonly calledBy?: Effect
  /** The look the log names for the move's animation (`[anim]`): a move, or a look of its own. */
  readonly anim?: string
  readonly miss?: true
  /** No animation (`[still]`). */
  readonly still?: true
  readonly notarget?: true
  /**
   * A Z-Move: the damaging Z-Move the log names (`[zeffect]`), or a status move used with
   * Z-Power, whose `Z-` the rule takes off.
   */
  readonly zMove?: true
}

/** The charge turn of a two-turn move (`-prepare`), after its `[still]` move line. */
interface PrepareEvent {
  readonly kind: 'prepare'
  readonly line: number
  readonly user: PlacedRef
  readonly move: string
  readonly target?: PlacedRef
}

/** A move's animation without its move line (`-anim`): Solar Beam's hit in sun, on its charge turn. */
interface AnimEvent {
  readonly kind: 'anim'
  readonly line: number
  readonly user: PlacedRef
  readonly move: string
  readonly target?: PlacedRef
  /** As on a move. */
  readonly spread?: readonly PlacedRef[]
  readonly miss?: true
  readonly notarget?: true
}

interface CantEvent {
  readonly kind: 'cant'
  readonly line: number
  readonly who: PlacedRef
  readonly reason: Effect
  readonly move?: string
}

interface MissEvent {
  readonly kind: 'miss'
  readonly line: number
  readonly user: PlacedRef
  readonly target?: PlacedRef
}

/** A one-hit KO move's knockout, after its hit. */
interface OhkoEvent {
  readonly kind: 'ohko'
  readonly line: number
}

/** A move that fails for want of a target; Gen 1's line names no Pokémon. */
interface NoTargetEvent {
  readonly kind: 'noTarget'
  readonly line: number
  readonly who?: PlacedRef
}

interface ImmuneEvent extends Caused {
  readonly kind: 'immune'
  readonly line: number
  readonly who: PlacedRef
  /** What the Pokémon is immune to, where the line names it (Own Tempo's `confusion`). */
  readonly effect?: Effect
}

interface FailEvent extends Caused {
  readonly kind: 'fail'
  readonly line: number
  readonly who: PlacedRef
  /** What failed: a status (`par`), `unboost`, a move. */
  readonly effect?: Effect
  /** The stat an `unboost` failure kept, as @pkmn/protocol gives it (`atk`). */
  readonly stat?: string
  /** Too little HP for the move (`[weak]`); in Gen 3, a Substitute's failure. */
  readonly weak?: true
}

interface BlockEvent {
  readonly kind: 'block'
  readonly line: number
  readonly who: PlacedRef
  readonly effect: Effect
  readonly move?: string
  readonly source?: PlacedRef
}

/** A move's HP change and the other HP changes of a turn. */
interface HpChange extends Caused {
  readonly line: number
  readonly who: PlacedRef
  readonly hp: HpFraction
  readonly status?: StatusName
  /** No text of its own; the HP bar still moves. */
  readonly silent?: true
}

interface DamageEvent extends HpChange, Hit {
  readonly kind: 'damage'
}

interface HealEvent extends HpChange {
  readonly kind: 'heal'
  /** Whose Wish came true. */
  readonly wisher?: PlacedRef
}

/** HP set outright, neither a hit nor a heal (Pain Split). */
interface SetHpEvent extends HpChange {
  readonly kind: 'setHp'
}

interface StatusEvent extends Caused {
  readonly kind: 'status'
  readonly line: number
  readonly who: PlacedRef
  readonly status: StatusName
}

interface CureStatusEvent {
  readonly kind: 'cureStatus'
  readonly line: number
  readonly who: PlacedRef
  readonly status: StatusName
  readonly cause?: Effect
  readonly silent?: true
  /** The cure shows the status's own message (`[msg]`). */
  readonly msg?: true
}

interface CureTeamEvent {
  readonly kind: 'cureTeam'
  readonly line: number
  readonly who: PlacedRef
  readonly cause?: Effect
}

/** A critical hit that no hit absorbed. */
interface CritEvent {
  readonly kind: 'crit'
  readonly line: number
  readonly who: PlacedRef
}

/** An effectiveness line that no hit absorbed. */
interface EffectivenessEvent {
  readonly kind: 'effectiveness'
  readonly line: number
  readonly who: PlacedRef
  readonly effectiveness: Effectiveness
}

/** Showdown's `-hitcount` after a multi-hit move's last hit; `who` is the move's target. */
interface HitCountEvent {
  readonly kind: 'hitCount'
  readonly line: number
  readonly who: PlacedRef
  readonly hits: number
}

export type ScriptEvent =
  | PlayerEvent
  | TeamSizeEvent
  | BattleStartEvent
  | TurnEvent
  | SwitchInEvent
  | FaintEvent
  | SimulatorMessageEvent
  | WinEvent
  | TieEvent
  | MoveEvent
  | PrepareEvent
  | AnimEvent
  | CantEvent
  | MissEvent
  | OhkoEvent
  | NoTargetEvent
  | ImmuneEvent
  | FailEvent
  | BlockEvent
  | DamageEvent
  | HealEvent
  | SetHpEvent
  | StatusEvent
  | CureStatusEvent
  | CureTeamEvent
  | StatChangeEvent
  | StatLimitEvent
  | StatResetEvent
  | NegativeStatResetEvent
  | CritEvent
  | EffectivenessEvent
  | HitCountEvent
  | EffectStartEvent
  | EffectEndEvent
  | EffectActivateEvent
  | TransformEvent
  | FormChangeEvent
  | ReplaceEvent
  | TerastallizeEvent
  | MegaEvolveEvent
  | ZPowerEvent
  | SingleTurnEvent
  | SingleMoveEvent
  | CopyBoostEvent
  | WeatherEvent
  | SideConditionEvent
  | FieldActivateEvent
  | FieldConditionEvent
  | ItemEvent
  | ItemEndEvent
  | AbilityEvent
  | SwapEvent
  | WaitingEvent
  | CombineEvent

/** The battle script of one battle log. */
export interface BattleScript {
  readonly gen: number
  /** The format as `|tier|` names it, such as `[Gen 3] OU`. */
  readonly format: string
  /** The `|gametype|doubles` line; absent for a single (#157). */
  readonly doubles?: { readonly line: number }
  readonly teams: Readonly<Record<Side, readonly TeamMember[]>>
  /** Both teams of Team Preview, for a log that holds it (#87); the page lists them. */
  readonly preview?: Preview
  /** In log order. */
  readonly events: readonly ScriptEvent[]
  /** In log order. */
  readonly dropped: readonly DroppedLine[]
}

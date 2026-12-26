// What the translation knows while it walks the battle script (plan §6): the trainers, the names
// of the team members, the active Pokémon, and the output with its fallbacks. Handlers read and
// write it; the rules of each scene live in their own modules.
import type { BattleScript, ScriptEvent } from '../../script/events'
import type { PlacedRef, PokemonRef, Side, TeamMember } from '../../script/types'
import { Gen3Error } from '../errors'
import { type Fallback, type Noted, sharedSlotGap } from '../fallbacks'
import type { BattlerPosition } from '../stream/format'
import type { Instruction } from '../stream/instructions'
import { splitForPrint } from '../text/charset'
import { type Mon, type NamedMon, nameMon } from '../text/names'
import type { Said } from '../text/phrases'
import { Active, namedPosition } from './active'
import { HeldHp, type TranslateOptions } from './held-hp'
import { type LineWait, printWaitOf } from './line-wait'
import type { SpreadHit, Spreads } from './spread-order'

/** The event of one kind, also where one event type carries two kinds (`sideStart | sideEnd`). */
export type EventOf<K extends ScriptEvent['kind']> = ScriptEvent extends infer E
  ? E extends { readonly kind: infer Kinds }
    ? K extends Kinds
      ? E
      : never
    : never
  : never

/** Whether `a` and `b` name the same team member. */
export const sameMon = (a: PokemonRef | undefined, b: PokemonRef) =>
  a?.side === b.side && a.index === b.index

/** An instruction and the battle log line it came from. */
export interface Placed {
  readonly line: number
  readonly instruction: Instruction
}

/** Text for one PRINT, with what a phrase or a name reports beside it. */
export type PrintText = string | { readonly text: string; readonly fallback?: Noted }

/** The leads' switch-ins, by side, while the intro sends them out. */
export type Leads = Readonly<Record<Side, EventOf<'switchIn'>[]>>

/** A spread move whose hits have played, while the lines of those hit follow (`spread.ts`). */
export interface Spread {
  readonly user: PlacedRef
  readonly hits: readonly SpreadHit[]
}

/** An ability pop-up that is up, as ABILITY's operands name it, and the line that raised it. */
export interface PopUp {
  readonly line: number
  readonly side: BattlerPosition
  readonly ability: number
}

/** A multi-hit move while its hits play (`hits.ts`). */
export interface MultiHit {
  /** The MOVE that plays again before every hit after the first; absent when the move plays none. */
  readonly move: Instruction | undefined
  /** Whether the target that the count line names faints in the move's own lines. */
  readonly faints: boolean
  hits: number
  /** The effectiveness of the hits with its tier, said once after the last. */
  effectiveness: Said | undefined
}

/** Lines that wait for the faint of `who`. */
export interface HeldLines {
  readonly who: PokemonRef
  readonly line: number
  readonly texts: readonly string[]
}

/**
 * Where the game says an item's lines in the hit after them: as the hit's result, after the
 * critical hit line (`Cmd_resultmessage`), or as the move ends, after the effectiveness
 * (`MoveEndResistBerryMessage`).
 */
export type HitStage = 'result' | 'moveEnd'

/** Instructions that wait for the hit on `who`, an item's or a Z-Move's (`hits.ts` says them). */
export interface HeldForHit {
  readonly who: PokemonRef
  readonly stage: HitStage
  readonly placed: readonly Placed[]
}

/** A Pokémon that its charge turn hid (`hidden.ts`). */
export interface Hidden {
  readonly who: PokemonRef
  /** The move whose charge hid it. */
  readonly move: string
  /** The user of the Sky Drop that lifted it, whose hit or faint brings it down (#146). */
  readonly liftedBy?: PokemonRef
  /** The index in `script.events` of the event after which it shows again, once known. */
  pendingAt?: number
}

/** A player as the header and the text show them. */
export interface Player {
  /** For the trainer table: fitted to the charset, plain spaces. */
  readonly header: string
  /** For text: fitted, no-break spaces. */
  readonly text: string
  /** The Showdown avatar of the player line, which picks the trainer pic (#20). */
  readonly avatar: string | undefined
}

export class Context {
  readonly instructions: Placed[] = []
  private sink: Placed[] = this.instructions
  readonly fallbacks: Fallback[] = []
  readonly players: Partial<Record<Side, Player>> = {}
  readonly teamSizes: Partial<Record<Side, number>> = {}
  /** The leads while the intro sends them out; INTRO's handler opens it. */
  leads: Leads | undefined
  /** The pop-up of an `-ability` line while it stays up over the events after it. */
  popUp: PopUp | undefined
  /** The Destiny Bond line whose holder takes its attacker down; the attacker's faint plays it. */
  takenDown: (EventOf<'effectActivate'> & { readonly who: PokemonRef }) | undefined
  /** The multi-hit move in hand, from its MOVE to its count line. */
  multiHit: MultiHit | undefined
  /** A multi-hit move's last lines, which its knocked out target's faint says. */
  afterFaint: HeldLines | undefined
  /** The lines that the next hit on a Pokémon says: its item's (#105, D8), a Z-Move's (#131). */
  afterHit: HeldForHit | undefined
  /** The Pokémon that their charge turns hid; only `hidden.ts` writes it. */
  hidden: readonly Hidden[] = []
  /** The index in `script.events` of the event in hand; the walk sets it. */
  at = 0
  /** The Pokémon whose move the log shows last; its own HP loss is no hit. */
  mover: PokemonRef | undefined
  /**
   * The events that an earlier one played ahead of their own line: a status Z-Move's Z effect, the
   * hits of a spread move.
   */
  readonly playedAhead = new Set<ScriptEvent>()
  /** The events played ahead whole, pop-up and all, which the translation skips (`protean.ts`). */
  readonly playedWhole = new Set<ScriptEvent>()
  /** What plays right before an event: a spread move that waits for earlier lines (`spread.ts`). */
  readonly playFirst = new Map<ScriptEvent, () => void>()
  /** The result line and its END, which wait for the log's last event (`end.ts`). */
  result: (() => void) | undefined
  /** The last spread move that hit. */
  spread: Spread | undefined
  /** The Pokémon that are out. */
  readonly active = new Active()
  /** The near Pokémon that came in under a disguise, each with the member it shows as (#258). */
  private readonly disguises = new Map<number, number>()
  /** The Pokémon that stand in their Gigantamax form; only `gigantamax.ts` writes it (#259). */
  readonly gigantamaxed = new Set<string>()
  private readonly named: Readonly<Record<Side, readonly NamedMon[]>>

  readonly script: BattleScript

  /** The spread moves of `script`, whose events stand in the game's order (`spread-order.ts`). */
  readonly spreads: Spreads

  readonly options: TranslateOptions

  /** The HP numbers the ROM holds after the instructions so far (#218). */
  readonly held: HeldHp

  constructor(script: BattleScript, spreads: Spreads = new Map(), options: TranslateOptions = {}) {
    this.script = script
    this.spreads = spreads
    this.options = options
    this.held = new HeldHp(script, options)
    const nameTeam = (side: Side) =>
      script.teams[side].map((member, index) => {
        const named = nameMon(side, member)
        this.note(this.firstLine({ side, index }), named.fallback)
        return named
      })
    this.named = { near: nameTeam('near'), far: nameTeam('far') }
  }

  emit(line: number, instruction: Instruction): void {
    this.sink.push({ line, instruction })
    this.held.play(instruction)
  }

  /** What `write` emits goes into `target` instead of the output. */
  capture(target: Placed[], write: () => void): void {
    this.sink = target
    try {
      write()
    } finally {
      this.sink = this.instructions
    }
  }

  /**
   * One PRINT, or several where the text is too long for one. `after` is the line's row of
   * LINE_WAITS, whose PRINT_WAIT goes before the last PRINT.
   */
  print(line: number, text: PrintText, after?: LineWait): void {
    const { text: shown, fallback } = typeof text === 'string' ? { text } : text
    this.note(line, fallback)
    const parts = splitForPrint(shown)
    const wait = printWaitOf(after)
    parts.forEach((part, at) => {
      if (wait !== undefined && at === parts.length - 1) this.emit(line, wait)
      this.emit(line, { op: 'print', text: part })
    })
  }

  note(line: number, fallback: Noted | undefined): void {
    if (fallback !== undefined) this.fallbacks.push({ line, ...fallback })
  }

  /** The HP a team member plays on: the maximum that the ROM holds of it now. */
  hpScale(ref: PlacedRef): number {
    return this.held.numbersAt(this.slotPositionOf(ref), ref.index).maxHp
  }

  /** The team member as the party table shows it. */
  member(ref: PokemonRef): NamedMon {
    const named = this.named[ref.side][ref.index]
    if (named === undefined)
      throw new Gen3Error(`no team member ${String(ref.index)} on the ${ref.side} side`)
    return named
  }

  /** The name of a Pokémon in a text; one under a disguise of the player's goes by the one it
   * shows as. */
  mon(ref: PokemonRef): Mon {
    return this.member({ side: ref.side, index: this.posesAs(ref) ?? ref.index }).mon
  }

  /** The team index of the member that `ref` shows as while it stands under a disguise. */
  posesAs(ref: PokemonRef): number | undefined {
    const stands = ref.side === 'near' && this.active.find(ref) !== undefined
    return stands ? this.disguises.get(ref.index) : undefined
  }

  /** The team member as the log reveals it: its species by the log's name, its shininess. */
  revealed(ref: PokemonRef): TeamMember {
    const member = this.script.teams[ref.side][ref.index]
    if (member === undefined)
      throw new Gen3Error(`no team member ${String(ref.index)} on the ${ref.side} side`)
    return member
  }

  player(side: Side): Player {
    const player = this.players[side]
    if (player === undefined) throw new Gen3Error(`the log names no player on the ${side} side`)
    return player
  }

  /** `ref` comes in at its position by `line`, or stands there as itself where a disguise ends; one
   * that is out twice is listed (#160, D7). */
  enter(ref: PlacedRef, line: number): void {
    this.active.enter(ref)
    if (ref.side === 'near') this.disguise(ref.index, this.options.poses?.get(line))
    if (this.active.isTwice(ref)) this.note(line, sharedSlotGap(this.revealed(ref).name))
  }

  private disguise(index: number, copied: number | undefined): void {
    if (copied === undefined) this.disguises.delete(index)
    else this.disguises.set(index, copied)
  }

  /** Where `ref` stands, which must be out: an op that names a battler names its position. */
  positionOf(ref: PlacedRef): BattlerPosition {
    const position = this.active.find(ref)
    if (position === undefined) {
      throw new Gen3Error(`team member ${String(ref.index)} is not active on the ${ref.side} side`)
    }
    return position
  }

  /**
   * The position an op names beside the team slot of `ref`, which may be on the bench: STATUS and
   * ITEM. A benched Pokémon takes its side's left position (#160, D6).
   */
  slotPositionOf(ref: PlacedRef): BattlerPosition {
    return this.active.find(ref) ?? namedPosition({ side: ref.side, index: ref.index })
  }

  /** The event `offset` places from the one in hand: -1 the one before, 1 the one after. */
  near(offset: number): ScriptEvent | undefined {
    return this.script.events[this.at + offset]
  }

  /**
   * The line that first sends the team member in, for what its name or form needs: a switch, or
   * the end of a disguise for a Pokémon that came in under Illusion's.
   */
  firstLine(ref: PokemonRef): number {
    const entry = this.script.events.find(
      (event) =>
        (event.kind === 'switchIn' || event.kind === 'replace') &&
        event.who.side === ref.side &&
        event.who.index === ref.index,
    )
    return entry?.line ?? 0
  }
}

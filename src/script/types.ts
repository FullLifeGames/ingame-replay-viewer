// The battle script's shared words: sides, team members, HP, effects and dropped lines. The
// events themselves are in `events.ts`.

/**
 * Why a battle log line is a dropped line. `state` marks a line whose state the client keeps and
 * a later line shows (`-mustrecharge`: the next turn's `cant`), or a one-turn state the game never
 * shows (Roost's turn without the Flying type). `rejoin` marks a player line after the start, which
 * Showdown writes as someone rejoins or leaves. `preview` marks a Team Preview line, for which the
 * intro's balls show each team and the page lists both teams, or an open team sheet. `format` marks
 * a line a format writes for its own client (`|custom|`). `unknown` and `unsupported` mark lines the
 * battle script cannot show yet; no test replay may contain them, not even an `unsupported` line
 * whose kind the named list (`census.ts`) gives a reason in one of its three groups.
 */
export type DropReason =
  | 'spacer'
  | 'timestamp'
  | 'chat'
  | 'rejoin'
  | 'timer'
  | 'rule'
  | 'metadata'
  | 'upkeep'
  | 'room'
  | 'hint'
  | 'debug'
  | 'state'
  | 'preview'
  | 'format'
  | 'unknown'
  | 'unsupported'

/** A battle log line that is not shown in the game, with the reason. */
export interface DroppedLine {
  readonly line: number
  readonly text: string
  readonly reason: DropReason
  /** What was left unread, for an `unsupported` line. */
  readonly detail?: string
}

/** A side as the target game shows it; `refs.ts` knows which player it is. */
export type Side = 'near' | 'far'

/** A player of a battle, as the log names them. */
export type Player = 'p1' | 'p2'

/** A Pokémon as an index into `teams[side]`, in order of first appearance. */
export interface PokemonRef {
  readonly side: Side
  readonly index: number
}

/**
 * Where a Pokémon stands in a double: on its side's own left or right, as the games name their
 * positions, not the screen's. The first Pokémon a side sends out stands on the left.
 */
export type Position = 'left' | 'right'

/** A Pokémon an event names; in a double it has its position, but for one out of place. */
export interface PlacedRef extends PokemonRef {
  readonly position?: Position
}

/** HP on the log's own scale: `71/100` stays 71 of 100, `24/48` stays 24 of 48. */
export interface HpFraction {
  readonly hp: number
  readonly max: number
}

/** An effect as the log names it (`item: Leftovers`, `Sandstorm`). */
export interface Effect {
  readonly name: string
  readonly kind?: 'move' | 'item' | 'ability'
}

/** A revealed team member; members the log never shows count only in `teamSize`. */
export interface TeamMember {
  readonly species: string
  /** The nickname, or the species when the log gives none. */
  readonly name: string
  readonly gender?: 'M' | 'F'
  readonly level: number
  readonly shiny: boolean
}

/** A team member as Team Preview shows it, before the battle reveals any nickname. */
export interface PreviewMember {
  /** @pkmn's species name; a hidden forme such as `Arceus-*` reads as its base species. */
  readonly species: string
  readonly gender?: 'M' | 'F'
  readonly level: number
}

/** Both sides' teams as Team Preview shows them, each in the log's order. */
export type Preview = Readonly<Record<Side, readonly PreviewMember[]>>

/**
 * A set of an open team sheet (#168), with @pkmn's names: the species, never a nickname. A part
 * the sheet leaves out is absent, such as the Tera type of a Champions sheet.
 */
export interface SheetMember {
  readonly species: string
  readonly item?: string
  readonly ability?: string
  readonly moves: readonly string[]
  readonly nature?: string
  readonly teraType?: string
}

/** The sets of each side that showed an open team sheet, in the sheet's order. */
export type Sheets = Readonly<Partial<Record<Side, readonly SheetMember[]>>>

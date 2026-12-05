// The fallbacks of the Gen 5 backend (#106 to #110): what the game shows in place of content
// it lacks or cannot hold, and each event that does not play yet or plays only in part. The backend
// lists each one with its log line beside the battle script's dropped lines, as the Gen 3 backend
// does (src/gen3/fallbacks.ts).
import type { ScriptEvent } from '../../script/events.ts'

/**
 * `character`: a character of a name or a printed line that the battle's font lacks, which
 * shows as "?". `moves`: a move the log reveals past the four a Pokémon holds. `game`: what the
 * game shows that the log does not, as a lead's written ability that acts as it comes in (#109,
 * lane plan D4). `item`: an item the log reveals that Gen 5 lacks, which the party writes as
 * none (#139, D6). `set`: a member the log reveals no move, item or ability of, which holds what
 * the ruled set gives it (D4). `team`: a side whose team size exceeds the members the log shows;
 * the party holds those (D5). `name`: a trainer's or a Pokémon's name past the room the game keeps
 * for it, which shows cut short (#142, plan D11). `avatar`: the far trainer's avatar, which spells
 * no trainer class of the game, so the Youngster shows (#161).
 */
interface TeamFallback {
  readonly line: number
  readonly kind: 'character' | 'moves' | 'game' | 'item' | 'set' | 'team' | 'name' | 'avatar'
  readonly detail: string
}

/** `unplayed`: an event that Black 2 does not play yet (#110, lane plan D8). `line`: a line that
 * Black 2 has no message for and that neither prints nor plays, so nothing shows for it; a
 * message of the simulator, a winner and a tie print in the text box instead (#118), and an
 * empty message is a `line`. `plain`: a drag with no move or Red Card that forces it, which
 * plays with Roar's look (#142, plan D6), and `detail` names the drag with the move before it.
 * `event` is the battle script's kind of the event. */
interface EventFallback {
  readonly line: number
  readonly kind: 'unplayed' | 'line' | 'plain'
  readonly event: ScriptEvent['kind']
  readonly detail: string
}

export type Gen5Fallback = TeamFallback | EventFallback

/** Why a whole action waits (moves.ts): several hits, a called move, a charge turn the move
 * spends or a look of its own. Each event of the action names its cause. */
const HELD_CAUSES = ['several hits', 'a called move', 'a charge turn', 'a look alone'] as const

export type HeldCause = (typeof HELD_CAUSES)[number]

/** Why an event does not play yet (#141), the census's key: its kind has no rule that plays it
 * (rules.ts), its action waits whole (HELD_CAUSES), or no module writes it where it stands. */
export const UNPLAYED_CAUSES = ['a kind it does not play', ...HELD_CAUSES, 'no sequence'] as const

export type UnplayedCause = (typeof UNPLAYED_CAUSES)[number]

const HELD: ReadonlySet<UnplayedCause> = new Set(HELD_CAUSES)

/** Whether `cause` holds a whole action, so that each of its events belongs to its move. */
export const isHeldCause = (cause: UnplayedCause): cause is HeldCause => HELD.has(cause)

const UNPLAYED = 'Black 2 does not play this yet: '

/** The fallback of an event that Black 2 does not play yet, with its cause. */
export const unplayedFallback = (event: ScriptEvent, cause: UnplayedCause): Gen5Fallback => ({
  line: event.line,
  kind: 'unplayed',
  event: event.kind,
  detail: `${UNPLAYED}${cause}`,
})

/** The cause an unplayed fallback names, or undefined for any other fallback. */
export function causeOf(fallback: Gen5Fallback): UnplayedCause | undefined {
  if (fallback.kind !== 'unplayed') return undefined
  const named = fallback.detail.slice(UNPLAYED.length)
  return UNPLAYED_CAUSES.find((cause) => cause === named)
}

/** The fallback of an event whose line Black 2 lacks. */
export const lineFallback = (event: ScriptEvent, detail: string): Gen5Fallback => ({
  line: event.line,
  kind: 'line',
  event: event.kind,
  detail,
})

/** The fallback of a drag that plays with Roar's look in place of its own; `move` is the log's
 * last move before it, if any. */
export const plainFallback = (event: ScriptEvent, move: string | undefined): Gen5Fallback => ({
  line: event.line,
  kind: 'plain',
  event: event.kind,
  detail: `a drag${move === undefined ? '' : ` after ${move}`} shows Roar's look in place of its own`,
})

/** The fallbacks in line order; fallbacks of one line keep their order. */
export const inLineOrder = (fallbacks: readonly Gen5Fallback[]): Gen5Fallback[] =>
  [...fallbacks].sort((a, b) => a.line - b.line)

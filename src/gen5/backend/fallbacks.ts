// The fallbacks of the Gen 5 backend (#106 to #110): what the game shows in place of content
// it lacks or cannot hold, and each event that does not play yet or plays only in part. The backend
// lists each one with its log line beside the battle script's dropped lines, as the Gen 3 backend
// does (src/gen3/fallbacks.ts).
import { toID } from '@pkmn/dex'

import { dragLookDetail, unplayedDetail, type UnplayedWhy } from '../../script/details.ts'
import type { ScriptEvent } from '../../script/events.ts'
import type { Effect } from '../../script/types.ts'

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

/** `line`: a line that Black 2 has no message for and that neither prints nor plays, so nothing
 * shows for it; a message of the simulator, a winner and a tie print in the text box instead
 * (#118), and an empty message is a `line`. `plain`: a drag with no move or Red Card that forces
 * it, which plays with Roar's look (#142, plan D6), and `detail` names the drag with the move
 * before it. `disguise`: the player's own Zoroark, which the game shows under another name than
 * Showdown's log, undisguised among them (#199). `event` is the battle script's kind of the event. */
interface EventFallback {
  readonly line: number
  readonly kind: 'line' | 'plain' | 'disguise'
  readonly event: ScriptEvent['kind']
  readonly detail: string
}

/** An event that Black 2 does not play yet (#110, lane plan D8), with its `cause`, the census's
 * key, beside the detail in the visitor's words (#170, D1). */
interface UnplayedFallback {
  readonly line: number
  readonly kind: 'unplayed'
  readonly event: ScriptEvent['kind']
  readonly cause: UnplayedCause
  readonly detail: string
}

export type Gen5Fallback = TeamFallback | EventFallback | UnplayedFallback

/** Why a whole action waits (moves.ts): several hits, a called move, a charge that charge.ts does
 * not play, such as a Power Herb's skip, a look of its own, or a spread move that hits a doll
 * (spread.ts, #167). Each event of the action names its cause. */
const HELD_CAUSES = [
  'several hits',
  'a called move',
  'a charge turn',
  'a look alone',
  'a doll among the targets',
] as const

export type HeldCause = (typeof HELD_CAUSES)[number]

/** Why an event does not play yet (#141), the census's key: its kind has no rule that plays it
 * (rules.ts), its action waits whole (HELD_CAUSES), or no module writes it where it stands. */
export const UNPLAYED_CAUSES = ['a kind it does not play', ...HELD_CAUSES, 'no sequence'] as const

export type UnplayedCause = (typeof UNPLAYED_CAUSES)[number]

const HELD: ReadonlySet<UnplayedCause> = new Set(HELD_CAUSES)

/** Whether `cause` holds a whole action, so that each of its events belongs to its move. */
export const isHeldCause = (cause: UnplayedCause): cause is HeldCause => HELD.has(cause)

/** The words of each cause in the shared table of details. */
const WHY = {
  'a kind it does not play': 'kind',
  'several hits': 'hits',
  'a called move': 'called',
  'a charge turn': 'charge',
  'a look alone': 'look',
  'a doll among the targets': 'doll',
  'no sequence': 'noWay',
} as const satisfies Record<UnplayedCause, UnplayedWhy>

/** The fields that name an event's effect, the first one present counting; `kind` keeps every
 * event assignable. */
interface Named {
  readonly kind: string
  readonly effect?: Effect
  readonly condition?: Effect
  readonly reason?: Effect
  readonly item?: string
  readonly ability?: string
  readonly cause?: Effect
  readonly status?: string
}

const EFFECT_FIELDS = [
  'effect',
  'condition',
  'reason',
  'item',
  'ability',
  'cause',
  'status',
] as const

/** The log's name of the effect `event` names, if any (#170, D7). */
function effectOf(event: ScriptEvent): string | undefined {
  const named: Named = event
  const found = EFFECT_FIELDS.map((field) => named[field]).find((one) => one !== undefined)
  return typeof found === 'string' ? found : found?.name
}

/** The effect that called the move opening `action`, if any; `repeat` where the move names
 * itself, as Gen 1 logs the turns a partial trap goes on (`[from] move: Clamp`). */
function callerOf(action: readonly ScriptEvent[]): Effect | 'repeat' | undefined {
  const [first] = action
  if (first?.kind !== 'move') return undefined
  const by = first.calledBy
  return by !== undefined && toID(by.name) === toID(first.move) ? 'repeat' : by
}

/** Why `event` waits for `cause` in the table's words: a hit count belongs to its multi-hit move,
 * whose lines before it wait as several hits. */
const whyOf = (event: ScriptEvent, cause: UnplayedCause): UnplayedWhy =>
  event.kind === 'hitCount' ? 'hits' : WHY[cause]

/** The move that opens `action`, if any. */
function moveOf(action: readonly ScriptEvent[]): string | undefined {
  const [first] = action
  return first?.kind === 'move' ? first.move : undefined
}

/** The detail of `event` for `cause`: the event's effect where the event itself waits, the
 * caller of the move that opens `action` for a called move, on its move line as the move itself,
 * and that move for a move of another kind that waits whole (D7; #195, plan D5). */
function detailOf(event: ScriptEvent, cause: UnplayedCause, action: readonly ScriptEvent[]) {
  if (cause !== 'a called move') {
    return unplayedDetail(
      whyOf(event, cause),
      isHeldCause(cause) ? moveOf(action) : effectOf(event),
    )
  }
  const caller = callerOf(action)
  if (caller === 'repeat') return unplayedDetail(caller, undefined)
  return unplayedDetail(event === action[0] ? 'calledMove' : 'called', caller?.name)
}

/** The lines a hit took into itself (src/script/hits.ts), if `event` is one. */
const foldedOf = (event: ScriptEvent): readonly number[] =>
  ('folded' in event ? event.folded : undefined) ?? []

/** The fallbacks of an event that Black 2 does not play yet, with its cause: a row at its line,
 * and one at each line it took into itself, with the same kind, cause and detail (#195, plan D9),
 * in line order. `action` holds the events of the move the event belongs to, where its cause
 * holds the whole action. */
export function unplayedFallbacks(
  event: ScriptEvent,
  cause: UnplayedCause,
  action: readonly ScriptEvent[] = [],
): Gen5Fallback[] {
  const detail = detailOf(event, cause, action)
  const lines = [...foldedOf(event), event.line].sort((a, b) => a - b)
  return lines.map((line) => ({ line, kind: 'unplayed', event: event.kind, cause, detail }))
}

/** The cause an unplayed fallback names, or undefined for any other fallback. */
export const causeOf = (fallback: Gen5Fallback): UnplayedCause | undefined =>
  fallback.kind === 'unplayed' ? fallback.cause : undefined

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
  detail: dragLookDetail(move),
})

/** The fallback of a send-in of the player's own Zoroark that the game shows under another name
 * than the log, or of the end of a disguise the game does not hold (#199). */
export const disguiseFallback = (event: ScriptEvent, detail: string): Gen5Fallback => ({
  line: event.line,
  kind: 'disguise',
  event: event.kind,
  detail,
})

/** The fallbacks in line order; fallbacks of one line keep their order. */
export const inLineOrder = (fallbacks: readonly Gen5Fallback[]): Gen5Fallback[] =>
  [...fallbacks].sort((a, b) => a.line - b.line)

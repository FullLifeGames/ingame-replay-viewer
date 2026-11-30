// The census of one Gen 5 OU replay against the Gen 5 backend (#141), with no emulator: each
// unplayed fallback by its cause, its event's kind and its effect, each simulator message with
// what becomes of it, or the refusal. Pure: the replay JSON and the numbers come in, and nothing
// of the numbers goes out. A refusal's digits are masked, since one can name a number of the game;
// the 2 of "Black 2" stays.
import { buildBattleScript } from '../src/script/build.ts'
import type { ScriptEvent } from '../src/script/events.ts'
import { readReplay } from '../src/script/replay.ts'
import { causeOf, type UnplayedCause } from '../src/gen5/backend/fallbacks.ts'
import { inGen5Shape } from '../src/gen5/backend/older.ts'
import { buildGen5Replay, type ReplayNumbers } from '../src/gen5/backend/replay.ts'
import { type Outcome, outcomesOf } from '../src/gen5/backend/rules.ts'
import { effectsOf } from './gen5-census-effect.ts'

/** One unplayed fallback: why it waits, its event's kind and the effect it belongs to. */
export interface CensusUnplayed {
  readonly cause: UnplayedCause
  readonly event: ScriptEvent['kind']
  readonly effect: string
}

/** A simulator message, its players' names masked, and what the backend makes of it. */
export interface CensusMessage {
  readonly text: string
  readonly outcome: Outcome['as']
}

interface CensusEntry {
  readonly id: string
  /** The upload day, `YYYY-MM-DD` in UTC, or `unknown`. */
  readonly date: string
  /** A Smogon tournament's replay, else one of the ladder. */
  readonly tournament: boolean
}

/** The census of one replay: what it holds unplayed and its messages, or why it does not build. */
export type CensusReplay =
  | (CensusEntry & {
      readonly unplayed: readonly CensusUnplayed[]
      readonly messages: readonly CensusMessage[]
    })
  | (CensusEntry & { readonly refused: string })

/** `text` with each of `names` masked as `<player>`. */
const masked = (text: string, names: readonly string[]) =>
  names.reduce((done, name) => (name === '' ? done : done.split(name).join('<player>')), text)

/** The entry's fields of a replay JSON as far as it holds them. */
function entryOf(json: unknown): CensusEntry {
  const fields = (typeof json === 'object' && json !== null ? json : {}) as Record<string, unknown>
  const id = typeof fields.id === 'string' ? fields.id : 'unknown'
  const time = fields.uploadtime
  const date =
    typeof time === 'number' ? new Date(time * 1000).toISOString().slice(0, 10) : 'unknown'
  return { id, date, tournament: id.startsWith('smogtours-') }
}

/** Each message of `events` with its players masked and its outcome. */
function messagesOf(events: readonly ScriptEvent[], players: readonly string[]): CensusMessage[] {
  const shaped = inGen5Shape(events)
  const outcomes = outcomesOf(shaped)
  return shaped.flatMap((event, i) =>
    event.kind === 'message'
      ? [{ text: masked(event.text, players), outcome: outcomes[i]?.as ?? 'unplayed' }]
      : [],
  )
}

/** The census of one replay JSON on `numbers`; a replay that does not build is refused with the
 * reason, its digits and its players' names masked. */
export function censusOf(json: unknown, numbers: ReplayNumbers): CensusReplay {
  const entry = entryOf(json)
  let names: readonly string[] = []
  try {
    const replay = readReplay(json)
    names = replay.players
    const script = buildBattleScript(replay.log)
    names = [...names, ...script.events.flatMap((e) => (e.kind === 'player' ? [e.name] : []))]
    const { fallbacks } = buildGen5Replay(script, numbers, replay.id)
    const effectOf = effectsOf(script, replay.log)
    const unplayed = fallbacks.flatMap((fallback) => {
      const cause = causeOf(fallback)
      if (cause === undefined || !('event' in fallback)) return []
      return [{ cause, event: fallback.event, effect: effectOf(fallback.line, cause) }]
    })
    return { ...entry, unplayed, messages: messagesOf(script.events, names) }
  } catch (error) {
    const reason = masked(error instanceof Error ? error.message : String(error), names)
    return { ...entry, refused: reason.replace(/(?<!Black )\d+/g, 'N') }
  }
}

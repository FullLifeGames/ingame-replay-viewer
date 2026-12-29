// The live stream of Emerald (#192, D8): the stream grows by parts while the battle plays. Each
// request and a log with a result gives the next part: the new instructions of the translation, then
// a CHOOSE where the request opens a menu, a PART_END where it says to wait for the other player
// (#265), or the END. The game holds the earlier translation already, so the new one must open with
// it unchanged, or the battle stops by name. The tables stay as the start fixed them: a foe that they
// do not hold as the log shows it comes by a MON at the front of its part (live-arrivals.ts, #258).
// The page writes `part` after the held bytes, then the new length (D3). A part may hold a line of
// the page before its CHOOSE, such as why a pick has no answer (#193). A double's request gives a
// part for each place that is asked (#251): the second holds its CHOOSE alone.
import type { Protocol } from '@pkmn/protocol'

import type { PlacePick } from '../live/answer'
import { followOrder } from '../live/party'
import type { Fallback } from './fallbacks'
import { chooseOf } from './live-choose'
import { arrivals } from './live-arrivals'
import { benchRecords } from './live-bench'
import { countPp, NO_PP_SEEN, ppAfter, ppNow, type PpSeen } from './live-pp'
import { partyRecords, withListed } from './live-sets'
import type { PosedScript } from './live-script'
import { inSlots, placesOf, slotOf } from './live-slots'
import { liveStart, type LiveStart } from './live-start'
import { LiveChangedError } from './live-stop'
import { encodeStream } from './stream/encode'
import { STREAM } from './stream/format'
import type { Instruction } from './stream/instructions'
import { fitCharset, splitForPrint } from './text/charset'
import { translate } from './translate'

/** What the game holds of a live battle. */
export interface LiveStream {
  readonly start: LiveStart
  /** The translation's instructions that the game holds, without the page's own CHOOSEs. */
  readonly held: readonly Instruction[]
  /** Every instruction of the stream: the held ones, and the page's own, such as CHOOSE. */
  readonly whole: readonly Instruction[]
  /** The whole stream's bytes, header and tables first; empty before the first part. */
  readonly bytes: Uint8Array
  /** The stream holds its END. */
  readonly ended: boolean
  /** The PP the requests of the parts showed. */
  readonly pp: PpSeen
  /** The fallbacks of the items and moves in the records of the player's party. */
  readonly listed: readonly Fallback[]
  /** The script that `held` is the translation of, with that translation's fallbacks. */
  readonly translated?: Translated
}

interface Translated {
  readonly script: PosedScript
  readonly fallbacks: readonly Fallback[]
}

/** A part and the stream with it. */
export interface LivePart {
  readonly stream: LiveStream
  /** The instruction bytes past the ones the game held: the page writes them first. */
  readonly part: Uint8Array
  /** The instructions' length now, which the page writes into the header last. */
  readonly length: number
  /** The start's fallbacks and the translation's, in line order. */
  readonly fallbacks: readonly Fallback[]
}

const same = (a: Instruction, b: Instruction | undefined): boolean =>
  b !== undefined && JSON.stringify(a) === JSON.stringify(b)

/** Throws by name when `next` does not open with `held`. */
function checkHeld(held: readonly Instruction[], next: readonly Instruction[]): void {
  held.forEach((instruction, at) => {
    if (same(instruction, next[at])) return
    throw new LiveChangedError({
      number: at + 1,
      op: instruction.op,
      gone: next[at] === undefined,
    })
  })
}

/** A line of the page in as many PRINTs as it needs, its characters fitted to the charset. */
const printsOf = (line: string): Instruction[] =>
  line === ''
    ? []
    : splitForPrint(fitCharset(line).text).map((text) => ({ op: 'print', text }) as const)

/** What the page asks of a part beside the log and the request. */
export interface Ask {
  /** A line of the page for the text box, which a CHOOSE's part prints before the menu opens. */
  readonly line?: string | undefined
  /** The picks of the places before the one to ask, as `chooseOf` takes them. */
  readonly picks?: readonly PlacePick[]
}

/** What the log has spent of the party's moves, where `indexes` has the team index at each row of
 * the request's list and `order` its party slot. */
function countedIn(
  request: Protocol.Request,
  { gen, spent = () => [] }: PosedScript,
  indexes: readonly number[],
  order: readonly number[],
) {
  const members = (request.side?.pokemon ?? []).map(({ moves }, row) => {
    return { slot: order[row] ?? row, index: indexes[row] ?? row, moves }
  })
  return countPp(members, spent, gen)
}

/** The page's own instructions at the end of a part, what the request shows of the bench that no
 * log line told, the records of the player's party that changed, the line and the menu `request`
 * opens, or PART_END where it says to wait, with the PP seen from that request on. `whole` holds the
 * part's instructions before them. */
function asked(
  { start, whole, pp, listed }: LiveStream,
  script: PosedScript,
  request: Protocol.Request | undefined,
  { line = '', picks }: Ask,
): (Pick<LiveStream, 'pp' | 'listed'> & { own: Instruction[] }) | undefined {
  if (request === undefined) return undefined
  const { places } = placesOf(start, script)
  const indexes = followOrder(places.order, script.events, 'near')
  const order = indexes.map((index) => slotOf(places.brought, index))
  const counted = countedIn(request, script, indexes, order)
  const seen = ppAfter(pp, counted, request, order)
  const now = ppNow(seen, counted)
  const from = { pp: now, ...(picks === undefined ? {} : { picks }) }
  const choose = chooseOf(request, order, from)
  if (choose === undefined && request.requestType !== 'wait') return undefined
  const read = { request, order, pp: now, gen: script.gen }
  const records = partyRecords(whole, read, listed)
  const own: Instruction[] = [
    ...benchRecords(start.tables, whole, request, order),
    ...records.instructions,
    ...printsOf(line),
    choose === undefined ? { op: 'partEnd' } : { op: 'choose', ...choose },
  ]
  return { own, pp: seen, listed: records.listed }
}

/** The disguises of `script` by team index, where `order` has the index at each row of the first
 * request's list. */
const posesIn = ({ poses }: PosedScript, order: readonly number[]): ReadonlyMap<number, number> =>
  new Map([...(poses ?? [])].map(([line, row]) => [line, order[row] ?? row]))

/** The translation of `script` with the near party's slots, which opens with what the game holds,
 * and the MONs that its new instructions need. The same script object gives the held one back, as
 * it was translated already. */
function translationOf({ start, held, translated }: LiveStream, script: PosedScript) {
  if (translated?.script === script) {
    return { next: held, mons: [], fallbacks: translated.fallbacks }
  }
  const { script: whole, places } = placesOf(start, script)
  const { nearMaxHp, order } = places
  const translation = translate(whole, { nearMaxHp, live: true, poses: posesIn(script, order) })
  const instructions = translation.instructions.map(({ instruction }) => instruction)
  const next = inSlots(instructions, places.brought)
  checkHeld(held, next)
  const records = { table: start.tables.parties.far, shown: translation.parties.far }
  const mons = arrivals(records, held, next.slice(held.length))
  return { next, mons, fallbacks: translation.fallbacks }
}

/** Whether a request that says to wait finds every line in the game already, as at a rejoin or when
 * the server sends it again. A late start, with no bytes yet, always gets its part. */
const waitsStill = (
  { bytes, held }: LiveStream,
  request: Protocol.Request | undefined,
  next: readonly Instruction[],
): boolean => request?.requestType === 'wait' && bytes.length > 0 && next.length === held.length

/** What `grow` reads beside the stream and the battle. */
export interface Growing extends Ask {
  /** What the game plays in place of the instructions so far, those of the page at the end aside:
   * the start of a battle past turn 1 (live-late.ts). */
  readonly opened?: (played: readonly Instruction[]) => readonly Instruction[]
}

/** `stream` with the part that the battle asks for, as `nextPart` says it. */
export function grow(
  stream: LiveStream,
  script: PosedScript,
  request: Protocol.Request | undefined,
  { opened = (played) => played, ...ask }: Growing = {},
): LivePart | undefined {
  if (stream.ended) return undefined
  const { start } = stream
  const { next, mons, fallbacks } = translationOf(stream, script)
  if (waitsStill(stream, request, next)) return undefined
  const ended = next.at(-1)?.op === 'end'
  const played = opened([...stream.whole, ...mons, ...next.slice(stream.held.length)])
  const menu = ended
    ? { own: [], pp: stream.pp, listed: stream.listed }
    : asked({ ...stream, whole: played }, script, request, ask)
  if (menu === undefined) return undefined
  const { own, pp, listed } = menu
  const whole = [...played, ...own]
  const bytes = encodeStream({ ...start.tables, instructions: whole })
  const before = stream.bytes.length === 0 ? STREAM.tablesEnd : stream.bytes.length
  const translated = { script, fallbacks }
  return {
    stream: { start, held: next, whole, bytes, ended, pp, listed, translated },
    part: bytes.slice(before),
    length: bytes.length - STREAM.tablesEnd,
    fallbacks: withListed([...start.fallbacks, ...fallbacks], listed),
  }
}

/** The first part, at the player's first request for a move at turn 1. Throws by name as
 * `liveStart` does. */
export function beginLive(script: PosedScript, request: Protocol.MoveRequest): LivePart {
  const start = liveStart(script, request)
  const bytes = new Uint8Array()
  const empty = { start, held: [], whole: [], bytes, ended: false, pp: NO_PP_SEEN, listed: [] }
  const first = grow(empty, script, request)
  if (first === undefined) throw new Error('the first request opens no menu')
  return first
}

/**
 * The next part for the log `script` and the player's open `request`: a CHOOSE when the request
 * opens a menu, a PART_END when it says to wait and the log has new instructions, the END when the
 * log holds a result, and nothing otherwise, when no request is open, every asked place has its pick
 * or the stream ended. Throws a `LiveChangedError` when the log changed what the game played.
 */
export function nextPart(
  stream: LiveStream,
  script: PosedScript,
  request: Protocol.Request | undefined,
  ask?: Ask,
): LivePart | undefined {
  return grow(stream, script, request, ask)
}

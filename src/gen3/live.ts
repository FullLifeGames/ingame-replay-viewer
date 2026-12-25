// The live stream of Emerald (#192, D8): the stream grows by parts while the battle plays. Each
// request that opens a menu, and a log with a result, gives the next part: the new instructions of
// the translation, then a CHOOSE or the END. The game holds the earlier translation already, so
// the new one must open with it unchanged, or the battle stops by name. The tables stay as the
// start fixed them, but for a foe's forme and shininess that Team Preview hid (live-fixes.ts). The
// page writes `part` after the held bytes, then the new length (D3). A part may hold a line of the
// page before its CHOOSE, such as why a pick has no answer (#193). A double's request gives a part
// for each place that is asked (#251): the second holds its CHOOSE alone.
import type { Protocol } from '@pkmn/protocol'

import type { PlacePick } from '../live/answer'
import { followOrder } from '../live/party'
import type { BattleScript } from '../script/events'
import type { Fallback } from './fallbacks'
import { chooseOf } from './live-choose'
import { correctedFar } from './live-fixes'
import { NO_PP_SEEN, ppAfter, type PpSeen } from './live-pp'
import { inSlots, placesOf, slotOf } from './live-slots'
import { liveStart, type LiveStart } from './live-start'
import { LiveChangedError } from './live-stop'
import { encodeStream } from './stream/encode'
import { type MonFix, STREAM } from './stream/format'
import type { Instruction, Party } from './stream/instructions'
import { fitCharset, splitForPrint } from './text/charset'
import { translate } from './translate'

/** What the game holds of a live battle. */
export interface LiveStream {
  readonly start: LiveStart
  /** The translation's instructions that the game holds, without the page's own CHOOSEs. */
  readonly held: readonly Instruction[]
  /** Every instruction of the stream: the held ones and the page's. */
  readonly whole: readonly Instruction[]
  /** The far table the game holds. */
  readonly far: Party
  /** The whole stream's bytes, header and tables first; empty before the first part. */
  readonly bytes: Uint8Array
  /** The stream holds its END. */
  readonly ended: boolean
  /** The PP the requests of the parts showed. */
  readonly pp: PpSeen
  /** The script that `held` is the translation of, with that translation's fallbacks. */
  readonly translated?: Translated
}

interface Translated {
  readonly script: BattleScript
  readonly fallbacks: readonly Fallback[]
}

/** A part and the stream with it. */
export interface LivePart {
  readonly stream: LiveStream
  /** The instruction bytes past the ones the game held: the page writes them first. */
  readonly part: Uint8Array
  /** The instructions' length now, which the page writes into the header last. */
  readonly length: number
  /** What the part corrects in the far table, which the page writes before the bytes. */
  readonly fixes: readonly MonFix[]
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

/** The page's own instructions at the end of a part, the line and the menu `request` opens, with
 * the PP seen from that request on. */
function asked(
  { start, pp }: LiveStream,
  script: BattleScript,
  request: Protocol.Request | undefined,
  { line = '', picks }: Ask,
): { own: Instruction[]; pp: PpSeen } | undefined {
  if (request === undefined) return undefined
  const { places } = placesOf(start, script)
  const order = followOrder(places.order, script.events, 'near').map((index) =>
    slotOf(places.brought, index),
  )
  const choose = chooseOf(request, order, { seen: pp, ...(picks === undefined ? {} : { picks }) })
  if (choose === undefined) return undefined
  const own: Instruction[] = [...printsOf(line), { op: 'choose', ...choose }]
  return { own, pp: ppAfter(pp, request, order) }
}

/** The translation of `script` with the near party's slots, which opens with what the game holds.
 * The same script object gives the held one back, as it was translated already. */
function translationOf({ start, held, far, translated }: LiveStream, script: BattleScript) {
  if (translated?.script === script) return { next: held, far, fallbacks: translated.fallbacks }
  const { script: whole, places } = placesOf(start, script)
  const translation = translate(whole, { nearMaxHp: places.nearMaxHp, live: true })
  const instructions = translation.instructions.map(({ instruction }) => instruction)
  const next = inSlots(instructions, places.brought)
  checkHeld(held, next)
  return { next, far: translation.parties.far, fallbacks: translation.fallbacks }
}

function grow(
  stream: LiveStream,
  script: BattleScript,
  request: Protocol.Request | undefined,
  ask: Ask = {},
): LivePart | undefined {
  if (stream.ended) return undefined
  const { start } = stream
  const { next, far, fallbacks } = translationOf(stream, script)
  const ended = next.at(-1)?.op === 'end'
  const menu = ended ? { own: [], pp: stream.pp } : asked(stream, script, request, ask)
  if (menu === undefined) return undefined
  const { own, pp } = menu
  const whole = [...stream.whole, ...next.slice(stream.held.length), ...own]
  const corrected = correctedFar(stream.far, far, stream.whole)
  const parties = { near: start.tables.parties.near, far: corrected.far }
  const bytes = encodeStream({ ...start.tables, parties, instructions: whole })
  const before = stream.bytes.length === 0 ? STREAM.tablesEnd : stream.bytes.length
  const translated = { script, fallbacks }
  return {
    stream: { start, held: next, whole, far: corrected.far, bytes, ended, pp, translated },
    part: bytes.slice(before),
    length: bytes.length - STREAM.tablesEnd,
    fixes: corrected.fixes,
    fallbacks: [...start.fallbacks, ...fallbacks],
  }
}

/** The first part, at the player's first request for a move at turn 1. Throws by name as
 * `liveStart` does. */
export function beginLive(script: BattleScript, request: Protocol.MoveRequest): LivePart {
  const start = liveStart(script, request)
  const bytes = new Uint8Array()
  const { far } = start.tables.parties
  const empty = { start, held: [], whole: [], far, bytes, ended: false, pp: NO_PP_SEEN }
  const first = grow(empty, script, request)
  if (first === undefined) throw new Error('the first request opens no menu')
  return first
}

/**
 * The next part for the log `script` and the player's open `request`: a CHOOSE when the request
 * opens a menu, the END when the log holds a result, and nothing otherwise, when the foe decides,
 * no request is open, every asked place has its pick or the stream ended. Throws a
 * `LiveChangedError` when the log changed what the game played.
 */
export function nextPart(
  stream: LiveStream,
  script: BattleScript,
  request: Protocol.Request | undefined,
  ask?: Ask,
): LivePart | undefined {
  return grow(stream, script, request, ask)
}

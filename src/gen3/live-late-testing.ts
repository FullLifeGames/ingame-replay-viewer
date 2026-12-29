// A battle of @pkmn/sim for the specs of a late start (#260): at each request of the player's the
// stream of a page that comes to the battle there, beside the one of a page that played along.
import { Dex } from '@pkmn/dex'
import type { Protocol } from '@pkmn/protocol'

import { firstBattle, isLate } from '../live/first-request'
import { FirstUnknownError } from '../live/first-unknown'
import { type LiveBattle, NO_BATTLE, receive } from '../live/battle'
import { readState } from './jump/state'
import type { BattleState, PlaceState, SlotState } from './jump/battle-state'
import { beginLive, type LivePart, type LiveStream, nextPart } from './live'
import { type LatePart, lateLive } from './live-late'
import { LiveScripts } from './live-script'
import type { Instruction } from './stream/instructions'
import { checkOrder } from './stream/order'
import { moveOf } from './tables/lookup'

const move = (request: Protocol.Request | undefined): Protocol.MoveRequest | undefined =>
  request?.requestType === 'move' ? request : undefined

/** A page that follows a battle from its first request on. */
class Page {
  stream: LiveStream | undefined
  readonly scripts: LiveScripts

  constructor(scripts = new LiveScripts(), stream?: LiveStream) {
    this.scripts = scripts
    this.stream = stream
  }

  /** Takes the battle as it stands, and gives the part it asks for. */
  hear(battle: LiveBattle): LivePart | undefined {
    const script = this.scripts.at(battle)
    if (script === undefined) return undefined
    const first = move(battle.request)
    const part = this.stream
      ? nextPart(this.stream, script, battle.request)
      : first && beginLive(script, first)
    if (part !== undefined) this.stream = part.stream
    return part
  }
}

/** A page that comes to `battle` as it stands, with the first request `kept` or none. */
function latePage(
  battle: LiveBattle,
  kept?: Protocol.Request,
): { readonly page: Page; readonly part: LatePart | undefined } {
  const first = firstBattle(battle, kept)
  const scripts = new LiveScripts()
  const at = scripts.begin(first)
  const request = move(first.request)
  if (at === undefined || request === undefined) throw new Error('the battle has no first request')
  const begun = beginLive(at, request).stream
  const script = scripts.at(battle)
  const part = script && lateLive(begun, script, battle.request)
  return { page: new Page(scripts, part?.stream), part }
}

/** An empty place shows nothing but itself; the look and the slot of a copy do not show. */
function placeOf(place: PlaceState) {
  if (place.left !== undefined) return { slot: place.slot, left: place.left }
  const stages = Object.fromEntries(Object.entries(place.stages).filter(([, sum]) => sum !== 0))
  return { ...place, stages, copy: place.copy?.species, look: undefined }
}

/** A slot. The species of a benched one counts for a Mega alone: its next entry sets it. */
const slotOf = (slot: SlotState | null) =>
  slot && {
    ...slot,
    lasting: slot.lasting?.species,
    species: slot.gimmick === 'mega' ? slot.species : undefined,
  }

/** What the game holds after the whole of `stream`, by the model of the jump. */
function heldBy({ start, whole }: LiveStream) {
  const state: BattleState = readState({ ...start.tables, instructions: whole }, whole.length)
  const { parties, places, text, weather, terrain } = state
  return {
    text,
    weather,
    terrain,
    near: parties.near.map(slotOf),
    far: parties.far.map(slotOf),
    places: Object.fromEntries(Object.entries(places).map(([at, place]) => [at, placeOf(place)])),
  }
}

type Held = ReturnType<typeof heldBy>

/** By the expansion's number, what a move's Max Move goes by: Max Guard for a status move, else its
 * type. */
const MAX_MOVES: ReadonlyMap<number, string> = new Map(
  Dex.moves
    .all()
    .filter(({ isMax, isZ }) => !isMax && !isZ)
    .flatMap(({ name, category, type }) => {
      const { number, fallback } = moveOf(name)
      return fallback ? [] : [[number, category === 'Status' ? 'Max Guard' : type] as const]
    }),
)

type Places = Extract<Instruction, { op: 'set' }>['moves']

/** The PP of the moves that a Gen 8 log does not tell apart, as Max Moves, summed. */
function byMaxMove(moves: Places) {
  const sums: Record<string, number> = {}
  for (const { move, pp } of moves) {
    const key = MAX_MOVES.get(move) ?? String(move)
    sums[key] = (sums[key] ?? 0) + pp
  }
  return sums
}

/** The stats and moves of the party, with their PP; in Gen 8 by Max Move. */
const setsOf = ({ whole, translated }: LiveStream) =>
  Array.from({ length: 6 }, (_, slot) => {
    const set = whole.findLast((one) => one.op === 'set' && one.slot === slot)
    if (set?.op !== 'set') return undefined
    const { stats, moves } = set
    if (translated?.script.gen !== 8) return [stats, moves]
    return [stats, moves.map(({ move, maxPp }) => [move, maxPp]), byMaxMove(moves)]
  })

/** Each record that a MON brought, with its level and its look, by the foe's slot. A slot holds
 * more than one where a MON went twice. */
function monsOf({ whole }: LiveStream) {
  const mons = whole.flatMap((one) => (one.op === 'mon' ? [one] : []))
  return Object.fromEntries(
    mons.map(({ slot }) => [slot, mons.filter((one) => one.slot === slot).map(({ mon }) => mon)]),
  )
}

/** What a page holds beside the game's state: the last instruction, the sets, the foes that came by
 * MON, and whether the battle ended. */
const menuOf = (stream: LiveStream) => ({
  last: stream.whole.at(-1),
  sets: setsOf(stream),
  mons: monsOf(stream),
  ended: stream.ended,
})

export interface LateRun {
  /** The requests past turn 1 at which a page came to the battle. */
  requests: number
  /** Why it could not, by the reason and the turn. */
  readonly unknown: string[]
  /** Where what a late page held was not what the page held that played along, by the turn: at the
   * request it came to, at the next one, and for the first late page at every one to the end. */
  readonly differences: string[]
  /** Each late start: how many instructions its opening has and what the game holds at its end, and
   * the near slots whose HP a MAX_HP behind it sets. */
  readonly starts: {
    readonly turn: number
    readonly opening: number
    readonly held: Held
    readonly written: readonly number[]
  }[]
}

/** The parts of `value` by their path, so that the order in which a model wrote them plays no part. */
function leaves(value: unknown, path = ''): string[] {
  if (value === undefined) return []
  if (typeof value !== 'object' || value === null) return [`${path}=${JSON.stringify(value)}`]
  return Object.entries(value).flatMap(([key, each]) => leaves(each, `${path}/${key}`))
}

/** What `ours` holds that `theirs` does not (`+`), and the other way round (`-`). */
function differing(ours: unknown, theirs: unknown): string[] {
  const [mine, other] = [new Set(leaves(ours)), new Set(leaves(theirs))]
  const more = [...mine].filter((each) => !other.has(each)).map((each) => `+${each}`)
  return [...more, ...[...other].filter((each) => !mine.has(each)).map((each) => `-${each}`)]
}

const turnOf = (log: string): number => log.split('|turn|').length - 1

/** What the page holds that heard `stream`, for a comparison. */
const allOf = (stream: LiveStream) => ({ ...heldBy(stream), ...menuOf(stream) })

/** The late pages of one battle, each against the page that played along. */
class Latecomers {
  readonly run: LateRun = { requests: 0, unknown: [], differences: [], starts: [] }
  /** The first page that came late, and the last one. */
  private first: Page | undefined
  private last: Page | undefined

  /** Compares each late page after `battle`, at which the one that played along holds `along`. */
  follow(battle: LiveBattle, along: LiveStream): void {
    for (const page of new Set([this.first, this.last])) {
      page?.hear(battle)
      if (page?.stream !== undefined) this.compare('later in', battle, page.stream, along)
    }
  }

  /** A page that comes at `battle`. */
  comes(battle: LiveBattle, kept: Protocol.Request | undefined, along: LiveStream): void {
    this.run.requests += 1
    const turn = turnOf(battle.log)
    try {
      const { page, part } = latePage(battle, kept)
      if (part === undefined) throw new Error(`no part at turn ${String(turn)}`)
      const { start, whole } = part.stream
      checkOrder({ ...start.tables, instructions: whole })
      const opening = { ...part.stream, whole: whole.slice(0, part.opening) }
      const written = whole
        .slice(part.opening)
        .flatMap((one) => (one.op === 'maxHp' && one.side === 'near' ? [one.slot] : []))
      this.run.starts.push({ turn, opening: part.opening, held: heldBy(opening), written })
      this.compare('at', battle, part.stream, along)
      this.first ??= page
      this.last = page
    } catch (error) {
      if (!(error instanceof FirstUnknownError)) throw error
      this.run.unknown.push(`${error.why} ${error.who}, turn ${String(turn)}`)
    }
  }

  private compare(when: string, { log }: LiveBattle, ours: LiveStream, theirs: LiveStream): void {
    const more = differing(allOf(ours), allOf(theirs))
    if (more.length === 0) return
    this.run.differences.push(`${when} turn ${String(turnOf(log))}: ${more.join(' ')}`)
  }
}

/** Compares a late start at each request of the battle in `messages`, with the first request kept or
 * without, and what the late pages hold after it. */
export function lateRun(messages: readonly string[], keeps: boolean): LateRun {
  const along = new Page()
  const late = new Latecomers()
  let battle = NO_BATTLE
  let kept: Protocol.Request | undefined
  for (const message of messages) {
    battle = receive(battle, message)
    const part = along.hear(battle)
    kept ??= move(battle.request)
    if (part === undefined) continue
    late.follow(battle, part.stream)
    if (isLate(battle) && battle.request !== undefined)
      late.comes(battle, keeps ? kept : undefined, part.stream)
  }
  return late.run
}

// The comparison of `npm run wasm:jump` (#217): what the module shows and holds at a turn that a
// jump opens, beside the whole replay at the same turn. A spec of the state cannot see a missing
// doll or a wrong palette; this reads the pixels. It says nothing about the first turn of a battle
// in the browser, or about the worker and the page.
import { FRAME_HEIGHT, FRAME_WIDTH } from '../src/web/wasm/frame.ts'
import { DEFAULT_THRESHOLD } from './op-frames.ts'

/** The rows above the text box. */
const SCENE_PIXELS = FRAME_WIDTH * 112

/** The values of a party's Pokémon, by the names of reads.ts. */
export const PARTY_VALUES = ['species', 'hp', 'maxHp', 'status'] as const
type PartyValue = (typeof PARTY_VALUES)[number]
export type PartyMon = Readonly<Record<PartyValue, number>>
export type Parties = Readonly<Record<'near' | 'far', readonly PartyMon[]>>

/** What a run shows and holds on the first frame of an op. */
export interface Moment {
  readonly frame: number
  /** The frame's 240x160 BGR555 words. */
  readonly words: Uint16Array
  readonly parties: Parties
  /** The headers of the songs and sounds that play, the low-HP beep's among them. */
  readonly songs: readonly number[]
}

/** A value of a party's Pokémon that the jump has to give as the whole replay does. */
export interface Watched {
  readonly side: 'near' | 'far'
  readonly slot: number
  readonly value: PartyValue
}

/** A jump to compare: the op names from TURN to the op after the turn's last one. */
export interface TurnPlan {
  readonly turn: number
  readonly ops: readonly string[]
  readonly watched: readonly Watched[]
  /** Why this turn's picture parts, where that is known. */
  readonly known?: string | undefined
}

/** The moments of the ops of `TurnPlan.ops`; TURN's own, and an op the run did not reach, are absent. */
export type Moments = readonly (Moment | undefined)[]

export interface PixelsApart {
  readonly scene: number
  readonly box: number
}

/** The pixels that differ in the scene and in the text box under it. */
export function pixelsApart(a: Uint16Array, b: Uint16Array): PixelsApart {
  let [scene, box] = [0, 0]
  for (let at = 0; at < FRAME_WIDTH * FRAME_HEIGHT; at++) {
    if (a[at] === b[at]) continue
    if (at < SCENE_PIXELS) scene++
    else box++
  }
  return { scene, box }
}

/** An op whose length differs from the whole replay's, in frames. */
interface Drift {
  readonly op: string
  readonly by: number
}

const lengthOf = (moments: Moments, at: number) =>
  (moments[at + 1]?.frame ?? Number.NaN) - (moments[at]?.frame ?? Number.NaN)

function driftsOf(ops: readonly string[], whole: Moments, jump: Moments): Drift[] {
  return ops.flatMap((op, at) => {
    const by = lengthOf(jump, at) - lengthOf(whole, at)
    return Number.isNaN(by) || by === 0 ? [] : [{ op, by }]
  })
}

/** Each value that differs, as `near 0 hp 40>100`, and whether the jump has to give it. */
function partiesApart(whole: Parties, jump: Parties, watched: readonly Watched[]) {
  const all = (['near', 'far'] as const).flatMap((side) =>
    whole[side].flatMap((mon, slot) => PARTY_VALUES.map((value) => ({ side, slot, value, mon }))),
  )
  return all.flatMap(({ side, slot, value, mon }) => {
    const got = jump[side][slot]?.[value]
    if (got === mon[value]) return []
    const text = `${side} ${String(slot)} ${value} ${String(mon[value])}>${String(got)}`
    const must = watched.some((w) => w.side === side && w.slot === slot && w.value === value)
    return [{ text, must }]
  })
}

export interface TurnVerdict {
  /** Each thing that must be equal and is not. */
  readonly problems: string[]
  /** What differs and may: pictures between the ops, lengths within the threshold, benched HP. */
  readonly notes: string[]
}

const text = ({ scene, box }: PixelsApart) => `${String(scene)}/${String(box)} pixels`

function comparePictures(ops: readonly string[], whole: Moments, jump: Moments): TurnVerdict {
  const [problems, notes]: [string[], string[]] = [[], []]
  ops.forEach((op, at) => {
    const [a, b] = [whole[at], jump[at]]
    if (at === 0) return
    if (a === undefined && b === undefined) return
    if (a === undefined || b === undefined) {
      problems.push(`${op} is op ${String(at)} of one run alone`)
      return
    }
    const apart = pixelsApart(a.words, b.words)
    if (apart.scene === 0 && apart.box === 0) return
    const ends = at === 1 || at === ops.length - 1
    ;(ends ? problems : notes).push(`${text(apart)} apart at op ${String(at)}, ${op}`)
  })
  return { problems, notes }
}

/** A jump beside the whole replay, over the ops of the turn it opens. */
export function compareTurn(plan: TurnPlan, whole: Moments, jump: Moments): TurnVerdict {
  const { problems, notes } = comparePictures(plan.ops, whole, jump)
  const [first, opened] = [whole[1], jump[1]]
  if (first === undefined || opened === undefined) {
    return { problems: ['the turn did not start in both runs'], notes }
  }
  for (const { op, by } of driftsOf(plan.ops, whole, jump)) {
    const long = `${op} takes ${String(Math.abs(by))} frames ${by > 0 ? 'more' : 'less'}`
    ;(Math.abs(by) > DEFAULT_THRESHOLD ? problems : notes).push(long)
  }
  for (const { text: value, must } of partiesApart(first.parties, opened.parties, plan.watched)) {
    ;(must ? problems : notes).push(value)
  }
  const songs = [first, opened].map((moment) => moment.songs.map(String).join(' ') || 'none')
  if (songs[0] !== songs[1]) problems.push(`sounds ${String(songs[0])}>${String(songs[1])}`)
  return { problems, notes }
}

/** The outcome of a turn in one word, and whether it fails the run. */
export function outcomeOf(plan: TurnPlan, { problems }: TurnVerdict) {
  if (problems.length === 0) {
    return plan.known === undefined
      ? { word: 'equal', fails: false }
      : { word: `equal, though known to part (${plan.known})`, fails: true }
  }
  return plan.known === undefined
    ? { word: 'PARTS', fails: true }
    : { word: `parts as known (${plan.known})`, fails: false }
}

const PLAYER = { next: 0x3c, status: 0x04, tracks: 0xffff } as const
const SOUND_INFO_POINTER = 0x03007ff0
const MUSIC_PLAYER_HEAD = 0x24
const MAX_PLAYERS = 16

/**
 * The song headers of the sound engine's players that play, in the players' order (MP2K spec 2.3):
 * bit 31 of a player's status pauses it, and its low half holds the tracks that still run.
 */
export function songsPlaying(memory: Uint8Array): number[] {
  const view = new DataView(memory.buffer, memory.byteOffset, memory.byteLength)
  const word = (at: number) => (at > 0 && at + 4 <= memory.length ? view.getUint32(at, true) : 0)
  const songs: number[] = []
  let player = word(word(SOUND_INFO_POINTER) + MUSIC_PLAYER_HEAD)
  for (let seen = 0; seen < MAX_PLAYERS && player !== 0; seen++) {
    const status = word(player + PLAYER.status)
    if (status >>> 31 === 0 && (status & PLAYER.tracks) !== 0) songs.push(word(player))
    player = word(player + PLAYER.next)
  }
  return songs
}

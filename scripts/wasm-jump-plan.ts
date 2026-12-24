// The streams of `npm run wasm:jump` (#217): a battle whole, and one stream per turn that opens
// there, made by the code the page ships. src/gen3/ imports without file extensions, as the page's
// bundler resolves them, so scripts/wasm-jump.ts loads this module through Vite's module runner.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { buildGen3Stream } from '../src/gen3/backend.ts'
import type { BattleState } from '../src/gen3/jump/battle-state.ts'
import { streamFromTurn } from '../src/gen3/jump/index.ts'
import { readState } from '../src/gen3/jump/state.ts'
import { returning, slotKey } from '../src/gen3/jump/visits.ts'
import { decodeStream } from '../src/gen3/stream/decode.ts'
import { encodeStream } from '../src/gen3/stream/encode.ts'
import { type BattlerPosition, sideOf } from '../src/gen3/stream/format.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { readReplay } from '../src/script/replay.ts'
import { REPLAY_DIR, replayFile } from './rom-shot-replays.ts'
import { PARTY_VALUES, type TurnPlan, type Watched } from './wasm-jump-compare.ts'
import { doll } from './wasm-jump-hand-doll.ts'
import { doubleHp, singleHp } from './wasm-jump-hand-hp.ts'
import { double, type HandBattle, single } from './wasm-jump-hand.ts'
import { looksBytes } from './wasm-looks-hand.ts'

/** A turn to compare, and the stream that opens at it. */
export interface JumpPlan extends TurnPlan {
  readonly bytes: Uint8Array
  /** The index of its TURN in the whole stream, and in the one that opens there. */
  readonly at: number
  readonly opening: number
}

export interface BattlePlan {
  readonly whole: Uint8Array
  readonly jumps: readonly JumpPlan[]
}

const SIDES = ['near', 'far'] as const

/**
 * What the jump has to give of the parties: all of a Pokémon on the field, and on the bench the
 * status and the maximum HP, with the species where a mark that lasts sets it for a return.
 */
function watchedIn(state: BattleState, rest: readonly Instruction[]): Watched[] {
  const again = returning(rest)
  const out = Object.entries(state.places)
    .filter(([, place]) => place.left === undefined)
    .map(([at, place]) => slotKey(sideOf(at as BattlerPosition), place.slot))
  return SIDES.flatMap((side) =>
    state.parties[side].flatMap((mon, slot) => {
      if (mon === null) return []
      const key = slotKey(side, slot)
      const marked = mon.lasting !== undefined || mon.gimmick === 'mega'
      const bench = marked && again.has(key) ? ['species', 'maxHp', 'status'] : ['maxHp', 'status']
      return PARTY_VALUES.filter((value) => out.includes(key) || bench.includes(value)).map(
        (value) => ({ side, slot, value }),
      )
    }),
  )
}

function jumpAt(stream: Stream, whole: Uint8Array, at: number, known?: string): JumpPlan {
  const { instructions } = stream
  const start = instructions[at]
  if (start?.op !== 'turn') throw new Error(`op ${String(at)} is no TURN`)
  const next = instructions.findIndex((one, index) => index > at && one.op === 'turn')
  const end = next === -1 ? instructions.length - 1 : next
  const { bytes, opening } = streamFromTurn(whole, start.number)
  return {
    ...{ turn: start.number, at, opening, bytes, known },
    ops: instructions.slice(at, end + 1).map(({ op }) => op),
    watched: watchedIn(readState(stream, at), instructions.slice(at)),
  }
}

const PERSIAN = 'the whole replay leaves Persian a pixel or two off after an animation of turn 16'

/** The turns of the test replays whose picture parts, with the reason. */
const KNOWN_IN_REPLAYS: Readonly<Record<string, ReadonlyMap<number, string>>> = {
  '1056095123': new Map([[4, "the whole replay still shows Air Lock's pop-up from turn 3"]]),
  '2717609379': new Map([17, 18, 19, 20].map((turn) => [turn, PERSIAN])),
  '2720945002': new Map([
    [12, 'the whole replay leaves Carbink 1 pixel left after an animation of turn 11'],
    [13, 'the whole replay leaves Carbink 1 pixel left after an animation of turn 11'],
  ]),
}

const HAND_BATTLES: Readonly<Record<string, () => HandBattle>> = {
  hand: single,
  'hand-double': double,
  'hand-hp': singleHp,
  'hand-hp-double': doubleHp,
  'hand-doll': doll,
}

const handBattle = (name: string): HandBattle | undefined => HAND_BATTLES[name]?.()

/** The bytes of a hand-made battle (the looks' too) or of the test replay with the id `name`. */
function bytesOf(name: string): Uint8Array {
  const hand = handBattle(name)
  if (hand !== undefined) return encodeStream(hand.stream)
  const looks = looksBytes(name)
  if (looks !== undefined) return looks
  const json: unknown = JSON.parse(readFileSync(join(REPLAY_DIR, replayFile(name)), 'utf8'))
  const { id, log } = readReplay(json)
  return buildGen3Stream(buildBattleScript(log), { id }).bytes
}

/** The battle `name` with a jump to each of `turns`, or to every turn where none is given. */
export function planBattle(name: string, turns: readonly number[]): BattlePlan {
  const whole = bytesOf(name)
  const known = handBattle(name)?.known ?? KNOWN_IN_REPLAYS[name]
  const stream = decodeStream(whole)
  const all = stream.instructions.flatMap((one, at) =>
    one.op === 'turn' ? [{ turn: one.number, at }] : [],
  )
  const missing = turns.filter((turn) => !all.some((one) => one.turn === turn))
  if (missing.length > 0) throw new Error(`${name} has no turn ${missing.join(', ')}`)
  const picked = all.filter(({ turn }) => turns.length === 0 || turns.includes(turn))
  return { whole, jumps: picked.map(({ turn, at }) => jumpAt(stream, whole, at, known?.get(turn))) }
}

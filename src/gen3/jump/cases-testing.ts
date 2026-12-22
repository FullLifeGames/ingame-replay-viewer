// Short battles for the jump to a turn (#217): what no test replay holds at the start of a turn.
// Each case says what the state must hold at its turn, so a log that loses its case fails too.
import { expect } from 'vitest'

import { buildBattleScript } from '../../script/build'
import type { Player } from '../../script/types'
import { buildGen3Stream } from '../backend'
import { decodeStream } from '../stream/decode'
import type { Instruction } from '../stream/instructions'
import type { BattleState, PlaceState } from './battle-state'
import { readState } from './state'
import { compareAt, turnsIn } from './testing'

const INTRO = ['|player|p1|Alice|1|', '|player|p2|Bob|2|', '|teamsize|p1|6', '|teamsize|p2|6']

export const switchTo = (place: string, name: string, hp = '100/100') =>
  `|switch|${place}: ${name}|${name}|${hp}`

export const single = (gen: number, alice: string, bob: string, ...lines: string[]) =>
  [
    `|gen|${String(gen)}`,
    ...[...INTRO, '|start'],
    ...[switchTo('p1a', alice), switchTo('p2a', bob), '|turn|1'],
    ...lines,
  ].join('\n') + '\n'

/** A double: Alice's two, then Bob's two, each side's left one first. */
export const double = (gen: number, [a, b, c, d]: readonly string[], ...lines: string[]) =>
  [
    ...[`|gen|${String(gen)}`, '|gametype|doubles', ...INTRO, '|start'],
    ...[switchTo('p1a', a ?? ''), switchTo('p1b', b ?? '')],
    ...[switchTo('p2a', c ?? ''), switchTo('p2b', d ?? ''), '|turn|1'],
    ...lines,
  ].join('\n') + '\n'

export const placesOf = (state: BattleState): PlaceState[] => Object.values(state.places)
export const slotsOf = ({ parties }: BattleState) =>
  [...parties.near, ...parties.far].filter((slot) => slot !== null)
export const benchedIn = (state: BattleState) =>
  (['near', 'far'] as const).flatMap((side) =>
    state.parties[side].filter(
      (slot, index) =>
        slot !== null &&
        !Object.entries(state.places).some(
          ([at, place]) => at.startsWith(side) && place.slot === index,
        ),
    ),
  )
export const entersLater = (rest: readonly Instruction[]) =>
  rest.some(({ op }) => op === 'switchIn')

export interface Case {
  readonly name: string
  readonly log: string
  readonly turn: number
  /** Whether the state at the turn, or the replay after or before it, holds the case. */
  readonly holds: (
    state: BattleState,
    rest: readonly Instruction[],
    before: readonly Instruction[],
  ) => boolean
}

/** Whether each turn of the case opens as it is in the whole replay, and its turn holds the case. */
export function expectCase({ log, turn, holds }: Case, near: Player): void {
  const stream = decodeStream(buildGen3Stream(buildBattleScript(log, near)).bytes)
  const at = stream.instructions.findIndex((one) => one.op === 'turn' && one.number === turn)
  const [before, rest] = [stream.instructions.slice(0, at), stream.instructions.slice(at)]
  expect(holds(readState(stream, at), rest, before)).toBe(true)
  for (const each of turnsIn(stream)) {
    const { whole, jump, goesOn, shared } = compareAt(stream, each)
    expect(jump, `turn ${String(each)}`).toEqual(whole)
    expect(shared, `turn ${String(each)}`).toEqual([])
    expect(goesOn).toBe(true)
  }
}

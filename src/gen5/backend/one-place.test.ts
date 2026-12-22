import { describe, expect, it } from 'vitest'

import type { ScriptEvent } from '../../script/events.ts'
import { gen5ScriptOf } from '../../script/testing.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// Scene: a silent end of a bind that needs no cure (#202, review). The binder fainted, Showdown
// lets the hold go in silence, and the clear at the binder's faint played it. The end's line is
// in no block, so the list must name it, as it names the silent ends of Taunt and Encore.
const BIND_ENDS_SILENTLY = [
  '|turn|1',
  '|move|p1a: Dugtrio|Wrap|p2a: Tyranitar',
  '|-damage|p2a: Tyranitar|90/100',
  '|-activate|p2a: Tyranitar|move: Wrap|[of] p1a: Dugtrio',
  '|move|p2a: Tyranitar|Earthquake|p1a: Dugtrio',
  '|-damage|p1a: Dugtrio|0 fnt',
  '|faint|p1a: Dugtrio',
  '|-end|p2a: Tyranitar|Wrap|[partiallytrapped]|[silent]',
  '|',
  '|upkeep',
  '|switch|p1a: Skarmory|Skarmory, M|100/100',
  '|turn|2',
]

const key = (event: { line: number; event?: string; kind: string }) =>
  `${event.event ?? event.kind} ${String(event.line)}`

/** The events of `lines` that stand in no block and in no row of the list, and are not one that the
 * game shows by itself (those before the first turn, a turn's line, a weather's turn). */
function placeless(lines: readonly string[]): string[] {
  const script = gen5ScriptOf(...lines)
  const replay = buildGen5Replay(script, NUMBERS, 'one-place')
  const inBlocks = new Set(replay.blocks.flatMap((block) => block.lines))
  const listed = new Set(replay.fallbacks.map((one) => ('event' in one ? key(one) : '')))
  const shown = (event: ScriptEvent) =>
    event.kind === 'turn' || (event.kind === 'weather' && event.phase === 'upkeep')
  const first = script.events.findIndex((event) => event.kind === 'turn')
  return script.events
    .filter(
      (event, i) =>
        i > first && !shown(event) && !inBlocks.has(event.line) && !listed.has(key(event)),
    )
    .map(key)
}

describe('a silent end of a bind with no cure due', () => {
  it('stands in a block or in the list', () => {
    expect(placeless(BIND_ENDS_SILENTLY)).toEqual([])
  })

  it('is listed as unplayed', () => {
    const script = gen5ScriptOf(...BIND_ENDS_SILENTLY)
    const { fallbacks } = buildGen5Replay(script, NUMBERS, 'one-place')
    expect(fallbacks).toContainEqual(
      expect.objectContaining({ kind: 'unplayed', event: 'effectEnd' }),
    )
  })
})

// Scene: Perish Song's count of 0 faints both hearers at the turn's end. SC_FAINT goes out with the
// count, so the log's faint lines write nothing and each shows in the block of its count (#225).
describe('a Perish Song faint at a turn’s end', () => {
  const PERISH = [
    '|turn|1',
    '|move|p1a: Dugtrio|Perish Song|p1a: Dugtrio',
    '|-start|p1a: Dugtrio|perish3|[silent]',
    '|-start|p2a: Tyranitar|perish3|[silent]',
    '|-fieldactivate|move: Perish Song',
    '|',
    '|-start|p1a: Dugtrio|perish0',
    '|-start|p2a: Tyranitar|perish0',
    '|faint|p1a: Dugtrio',
    '|faint|p2a: Tyranitar',
    '|upkeep',
  ]

  it('stands in a block or in the list', () => {
    expect(placeless(PERISH)).toEqual([])
  })

  it('shows each faint line in the block of its count', () => {
    const script = gen5ScriptOf(...PERISH)
    const { blocks } = buildGen5Replay(script, NUMBERS, 'one-place')
    const lines = script.events.flatMap((event) => (event.kind === 'faint' ? [event.line] : []))
    const zeros = script.events.flatMap((event) =>
      event.kind === 'effectStart' && event.effect.name === 'perish0' ? [event.line] : [],
    )
    expect(zeros.map((zero) => blocks.find((block) => block.lines.includes(zero))?.lines)).toEqual(
      zeros.map((zero, i) => [zero, lines[i]]),
    )
  })
})

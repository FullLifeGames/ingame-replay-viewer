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

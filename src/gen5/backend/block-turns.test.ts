import { describe, expect, it } from 'vitest'

import { DOUBLES_REPLAYS, gen5ScriptOf, REPLAYS, replayScript } from '../../script/testing.ts'
import { blockTurns } from './block-turns.ts'
import { buildGen5Replay, PLAYED_GENS } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

const turnsOf = (script: Parameters<typeof blockTurns>[0], lines: number[][]) =>
  blockTurns(
    script,
    lines.map((of) => ({ lines: of })),
  )

// Scene: the panel beside the game says the turn of the block in hand (#220).
describe('blockTurns', () => {
  const script = gen5ScriptOf('|turn|1', '|move|p1a: Dugtrio|Splash|p1a: Dugtrio', '|turn|2')
  const turnLine = (number: number) =>
    script.events.find((event) => event.kind === 'turn' && event.number === number)?.line ?? NaN

  it('gives a block before the first turn line turn 1', () => {
    expect(turnsOf(script, [[turnLine(1) - 1]])).toEqual([1])
  })

  it('gives a block that begins with the turn’s own first action that turn', () => {
    expect(turnsOf(script, [[turnLine(1) + 1], [turnLine(2) + 1]])).toEqual([1, 2])
  })

  it('takes the first line of a block that runs across a turn line', () => {
    expect(turnsOf(script, [[turnLine(2) - 1, turnLine(2) + 1]])).toEqual([1])
  })

  // Scene: over every test replay Black 2 plays, the end's printed pages keep the last turn, and
  // the turn never falls and never skips.
  const played = [...REPLAYS, ...DOUBLES_REPLAYS]
    .map(({ id }) => ({ id, script: replayScript(id) }))
    .filter(({ script: one }) => PLAYED_GENS.includes(one.gen))

  it.each(played)('runs from 1 to the last turn of $id with no gap', ({ id, script: one }) => {
    const turns = blockTurns(one, buildGen5Replay(one, NUMBERS, id).blocks)
    const last = one.events.findLast((event) => event.kind === 'turn')
    expect(turns[0]).toBe(1)
    expect(turns.at(-1)).toBe(last?.kind === 'turn' ? last.number : undefined)
    const steps = turns.slice(1).map((turn, i) => turn - (turns[i] ?? 0))
    expect(steps.filter((step) => step !== 0 && step !== 1)).toEqual([])
  })
})

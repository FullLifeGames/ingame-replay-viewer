// The dry spec of the module's live runs that start late (#260): the player's Showdown tab reloads
// at turn 5, and the stream's first part goes to that turn with the catch-up.
import { describe, expect, it } from 'vitest'

import { decodeStream } from '../src/gen3/stream/decode.ts'
import { DryGame, dryRun } from './wasm-live-dry.ts'
import { checkScenes } from './wasm-live-report.ts'
import { setupOf } from './wasm-live-revival.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'

const RUNS = [
  { name: 'late', winner: 'p1', turns: 27, menus: 26, holds: 'disguise' },
  { name: 'late8', winner: 'p1', turns: 34, menus: 34, holds: 'dynamax' },
] as const

describe('whole battles that start at turn 5 (#260)', () => {
  it.each(RUNS)('$name goes there with a $holds, and plays to the end', (seed) => {
    const setup = setupOf(seed.name)
    let first: Uint8Array | undefined
    const { result } = dryRun(
      LIVE_SEEDS[seed.name],
      (stream) => {
        first = stream
        return new DryGame(stream, true)
      },
      setup,
    )
    const { instructions } = decodeStream(first ?? new Uint8Array())
    const turns = instructions.flatMap((one) => (one.op === 'turn' ? [one.number] : []))
    expect(turns).toEqual([5])
    const opening = instructions.slice(
      0,
      instructions.findIndex(({ op }) => op === 'turn'),
    )
    expect(opening.map(({ op }) => op)).toContain(seed.holds)
    expect(() => {
      checkScenes(seed.name, result.scenes)
    }).not.toThrow()
    const { winner, turns: last, menus } = result
    expect({ winner, last, menus }).toEqual({
      winner: seed.winner,
      last: seed.turns,
      menus: seed.menus,
    })
  })
})

// The dry spec of the module's live Gen 8 Random Battles (#259): the whole runs of
// scripts/wasm-live.ts without the module. It pins what each seed holds: the scenes of Dynamax are
// spread over the four runs, since no seed of a search held all of them.
import { describe, expect, it } from 'vitest'

import { dryRun } from './wasm-live-dry.ts'
import { checkScenes } from './wasm-live-report.ts'
import { setupOf } from './wasm-live-revival.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'

const LIMIT = { timeout: 120_000 }

const RUNS = [
  { name: 'random8-near', winner: 'p1', turns: 27, menus: 32 },
  { name: 'random8-far', winner: 'p2', turns: 30, menus: 37 },
  { name: 'random8-types', winner: 'p2', turns: 21, menus: 27 },
  { name: 'random8-fox', winner: 'p2', turns: 27, menus: 34 },
] as const

/** Every scene of Dynamax that a run must hold in one of the four. */
const DYNAMAX = [
  'dynamax',
  'foeDynamax',
  'gigantamax',
  'secondTurn',
  'thirdTurn',
  'gmaxMove',
  'endByTurn',
  'endBySwitch',
  'endByFaint',
  'bigHp',
]

describe('whole Gen 8 Random Battles played by keys (#259)', () => {
  it.each(RUNS)('$name holds each of its scenes and $winner wins', LIMIT, (seed) => {
    const setup = setupOf(seed.name)
    const { result } = dryRun(LIVE_SEEDS[seed.name], undefined, setup)
    expect(setup.format).toBe('gen8randombattle')
    expect(Object.keys(result.scenes)).toEqual(setup.random)
    expect(() => {
      checkScenes(seed.name, result.scenes)
    }).not.toThrow()
    const { winner, turns, menus } = result
    expect({ winner, turns, menus }).toEqual({
      winner: seed.winner,
      turns: seed.turns,
      menus: seed.menus,
    })
  })

  it('holds every scene of Dynamax in one run or another, and the player’s disguise', () => {
    const wanted = new Set(RUNS.flatMap(({ name }) => setupOf(name).random ?? []))
    expect([...wanted]).toEqual(expect.arrayContaining([...DYNAMAX, 'disguise']))
    expect(wanted).not.toContain('tera')
  })
})

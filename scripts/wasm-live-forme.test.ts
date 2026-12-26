// The dry spec of the module's live Random Battle of a forme of the battle (#259): the whole run of
// scripts/wasm-live.ts without the module. It pins what the seed holds: a Morpeko that leaves in its
// Hangry forme and one that faints in it, each with a menu after it, where the party list shows the
// Pokémon and the run compares both parties.
import { describe, expect, it } from 'vitest'

import { dryRun } from './wasm-live-dry.ts'
import { checkScenes } from './wasm-live-report.ts'
import { setupOf } from './wasm-live-revival.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'

const LIMIT = { timeout: 120_000 }

const setup = setupOf('random-forme')

describe('a whole Random Battle with a forme of the battle (#259)', () => {
  it('holds a Morpeko that leaves in its forme and one that faints in it', LIMIT, () => {
    const { result } = dryRun(LIVE_SEEDS['random-forme'], undefined, setup)
    expect(() => {
      checkScenes('random-forme', result.scenes)
    }).not.toThrow()
    expect(result.scenes).toMatchObject({ formeBack: 2, formeFaint: 1, tera: 2 })
    const { winner, turns, menus } = result
    expect({ winner, turns, menus }).toEqual({ winner: 'p2', turns: 46, menus: 55 })
  })

  // Seed 3: a Morpeko Terastallizes while Hangry and faints, and Showdown's request names it
  // "Morpeko" again while the game keeps the forme. The dry run throws at any difference.
  it('takes a Terastallized one that fainted in its forme', LIMIT, () => {
    expect(dryRun(3, undefined, setup).result.menus).toBe(33)
  })

  // Seed 103: the foe's Zoroark comes back under a disguise and its Life Orb takes it, which the
  // log tells of the copied one alone.
  it('takes a foe’s Zoroark that fell under another name', LIMIT, () => {
    expect(dryRun(103, undefined, setup).result.menus).toBeGreaterThan(16)
  })
})

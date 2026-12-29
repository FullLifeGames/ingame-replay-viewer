import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { TAUNT_SCENES } from './gen5-live-taunt-acts'
import { TAUNT_PLAN, TAUNT_SEED } from './gen5-live-taunt-battle'
import { dryRun } from './gen5-live-transform-dry'

// Scene: the live run of Taunt's words and the PP under Struggle (#272, `--taunt`). A near Mew with
// a Choice Scarf uses Psychic under a foe's Magic Room, so that no lock holds once the room ends,
// and a foe's Prankster Taunt stops its Splash: the game refuses Splash in Taunt's words. A turn
// later, after Psychic, it refuses it in the Scarf's. A near Blissey is taunted before its Splash
// and meets the Struggle menu with the PP it had. The dry mode plays the battle in @pkmn/sim.
const run = dryRun(REPLAY_NUMBERS, TAUNT_SEED, TAUNT_PLAN)
const menu = (turn: number) => run.menus[turn - 1]

describe('the Taunt single', () => {
  it('plays nine turns, each with a menu as the request has it', () => {
    expect(run.menus).toHaveLength(9)
    expect(run.turns).toBe(10)
    expect(run.mismatches).toEqual([])
    expect(run.refusedPicks).toEqual([])
  })

  it('holds every scene, but the one the frames alone show', () => {
    const inFrames = TAUNT_SCENES.filter((scene) => !run.scenes.has(scene))
    expect(inFrames).toEqual(['wordsDiffer'])
  })

  it("refuses Splash by Taunt first and by the Scarf's lock a turn later", () => {
    expect(run.refusals.tauntWords?.menu).toBe('Taunt')
    expect(run.refusals.lockWords?.menu).toBe('Choice')
    expect(run.refusals.tauntWords?.showdown).toBeDefined()
    expect(run.refusals.lockWords?.showdown).toBeDefined()
    expect(menu(5)?.bars).toEqual([undefined, 'Taunt', 'Taunt', 'Taunt'])
    expect(menu(6)?.bars).toEqual([undefined, 'Choice', 'Choice', 'Choice'])
  })

  it('keeps the PP of the taunted Blissey at its Struggle menu', () => {
    expect(menu(9)?.picked).toBe('struggle')
    expect(menu(9)?.moves).toEqual(['Splash 62/64', 'Soft-Boiled 16/16'])
    expect(menu(9)?.bars).toEqual(['Taunt', 'Taunt'])
  })

  it('compares the two refusals of Splash once the second stands', () => {
    expect(TAUNT_PLAN.steps.flatMap(({ words }) => (words ? [words] : []))).toEqual([
      ['tauntWords', 'lockWords', 'wordsDiffer'],
    ])
  })
})

import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import {
  TRANSFORM_PLAN,
  TRANSFORM_SCENES,
  TRANSFORM_SEED,
  TransformRun,
} from './gen5-live-transform-battle'
import { dryRun, EXPECTED_BARS, seedWithEveryScene } from './gen5-live-transform-dry'

// Scene: the live run of copied moves and the Choice lock (#241, `--transform`): a near Ditto leads
// with Imposter and copies a far Blissey, which brings Taunt, Disable and Torment; a far Snorlax
// brings Encore and Magic Room. A near Mew with a Choice Scarf uses Transform and is locked into a
// copied move, is later locked over Magic Room and runs out of PP, and a near Blissey mimics a move
// and loses it. A far Ditto copies the near front, and the near Ditto comes in against it. The page
// joins without Team Preview's request. The dry mode plays the battle in @pkmn/sim and follows
// Black 2's menu by the page's commands and writes (menu-testing.ts), so a spec checks every scene
// without the emulator.
const TURNS = 35
const run = dryRun(REPLAY_NUMBERS, TRANSFORM_SEED)
const at = (scene: string) => run.menus.find(({ scenes }) => scenes.some((one) => one === scene))
const FULL = ['Encore 5/5', 'Magic Room 5/5', 'Soft-Boiled 5/5', 'Recover 5/5']

describe('dryRun', () => {
  it('holds every scene', () => {
    expect(TRANSFORM_SCENES.filter((scene) => !run.scenes.has(scene))).toEqual([])
  })

  it('has the first menu hold the four moves that the leading Ditto copied', () => {
    expect(at('imposterLead')?.moves).toEqual([
      'Taunt 5/5',
      'Disable 5/5',
      'Torment 5/5',
      'Seismic Toss 5/5',
    ])
  })

  it('has the menu hold what Mew copies by its Transform', () => {
    expect(at('transform')?.moves).toEqual(FULL)
  })

  it('has the menu bar each refused copy by the bar of its scene, where Showdown bars it too', () => {
    expect(Object.keys(run.refusals).sort()).toEqual(Object.keys(EXPECTED_BARS).sort())
    for (const [scene, bar] of Object.entries(EXPECTED_BARS)) {
      const found = run.refusals[scene as keyof typeof EXPECTED_BARS]
      expect([scene, found?.menu]).toEqual([scene, bar])
      expect(found?.showdown).toBeDefined()
    }
  })

  // Scene: Mew is locked into a copied move, at one menu and at the one a turn later.
  it('bars the three other copied moves at two menus in a row under the Scarf', () => {
    const locked = run.menus.filter(
      ({ bars }) => bars.filter((bar) => bar === 'Choice').length === 3,
    )
    expect(locked.length).toBeGreaterThanOrEqual(2)
  })

  it('has Mew come back with its own moves and PP, all open', () => {
    const back = at('choiceEnd')
    expect(back?.moves).toEqual([
      'Transform 15/16',
      'Psychic 16/16',
      'Splash 3/64',
      'Soft-Boiled 16/16',
    ])
    expect(back?.bars).toEqual([undefined, undefined, undefined, undefined])
  })

  it('has Blissey hold the mimicked move at its base PP, and Mimic again once it left', () => {
    expect(at('mimic')?.moves[0]).toBe('Recover 10/10')
    expect(at('mimicEnd')?.moves[0]).toBe('Mimic 15/16')
  })

  // Scene: Black 2 plays no Mimic, so the list beside the game names its copy, once.
  it('lists a row for the mimicked move, from the menu after Mimic on', () => {
    const rows = run.menus.map(({ list }) => list.rows.filter((row) => row.includes('|Mimic|')))
    const first = run.menus.findIndex(({ scenes }) => scenes.includes('mimic'))
    expect(first).toBeGreaterThan(0)
    expect(rows.map((found) => found.length)).toEqual(run.menus.map((_, i) => (i < first ? 0 : 1)))
  })

  it('has the menu hold what Ditto copies as it comes in again', () => {
    expect(at('imposterSwitch')?.moves).toEqual(FULL)
  })

  // Scene: a second Magic Room ends the room that opened the other moves to Mew.
  it('has the menu open under Magic Room what the lock bars again once the room ends', () => {
    expect(at('roomOpen')?.bars).toEqual([undefined, undefined, undefined, undefined])
    const after = run.menus[run.menus.findIndex(({ scenes }) => scenes.includes('roomOpen')) + 1]
    expect(after?.bars).toEqual(['Choice', 'Choice', undefined, 'Choice'])
    expect(after?.picked).toBe('Splash')
  })

  it('leaves Splash without PP at the menu where Showdown lists Struggle alone', () => {
    const dry = at('struggle')
    expect(dry?.moves[2]).toBe('Splash 0/64')
    expect(dry?.bars).toEqual(['Choice', 'Choice', undefined, 'Choice'])
  })

  // Scene: the page heard no Team Preview request, and Ditto left with the moves it had copied.
  it("has the party keep the leading Ditto's own move once it left", () => {
    expect(at('dittoParty')?.scenes).toEqual(['dittoParty'])
    expect(run.mismatches).toEqual([])
  })

  it('bars nothing against a far Ditto that copied the near front', () => {
    expect(at('farTransform')?.bars).toEqual([undefined, undefined, undefined, undefined])
  })

  it('has Ditto keep its own move against a foe that already transformed', () => {
    expect(at('dittoOwn')?.moves).toEqual(['Transform 16/16'])
  })

  it('turns every pick of the game into the choice Showdown takes, on menus as the request', () => {
    expect(run.mismatches).toEqual([])
    expect(run.refusedPicks).toEqual([])
  })

  it(`ends within ${String(TURNS)} turns`, () => {
    expect(run.turns).toBeLessThanOrEqual(TURNS)
    expect(run.turns).toBeGreaterThanOrEqual(20)
  })

  it('plays the same battle each time', () => {
    const again = dryRun(REPLAY_NUMBERS, TRANSFORM_SEED)
    expect(again.menus.map(({ moves, bars }) => [moves, bars])).toEqual(
      run.menus.map(({ moves, bars }) => [moves, bars]),
    )
  })

  it('finds its seed', () => {
    expect(seedWithEveryScene(REPLAY_NUMBERS, TRANSFORM_SEED, TURNS, { tries: 1 })).toBe(
      TRANSFORM_SEED,
    )
  })
})

describe('TransformRun', () => {
  // Scene: at each menu the live run reads both parties from main RAM and compares them with the
  // backend's: the backend must build the battle so far.
  it('has the backend build the battle at each of its menus', () => {
    const live = new TransformRun(TRANSFORM_SEED, TRANSFORM_PLAN)
    let menus = 0
    for (let act = live.next(); act !== undefined; act = live.next()) {
      const { request, near } = live.orders(REPLAY_NUMBERS)
      expect(near).toHaveLength(request.length)
      expect(live.send(act.option.choice)).toBe(true)
      menus += 1
    }
    expect(menus).toBeGreaterThanOrEqual(20)
  })
})

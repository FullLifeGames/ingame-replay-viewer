import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { BARS_SEED, BARS_SCENES, BarsRun, seedWithEveryScene } from './gen5-live-bars-battle'
import { dryRun } from './gen5-live-bars-dry'

// Scene: the live run of the barred moves (#226, `--bars`): a near Blissey meets a far Blissey
// that brings Gravity, Heal Block, Disable and Torment, then a Snorlax that seals with Imprison;
// a Clefable with one move Struggles under Torment, and a Dragonite is locked into an Outrage that
// Torment bars. The dry mode plays the battle in @pkmn/sim and follows Black 2's menu by the
// commands the backend sends (menu-testing.ts), so a spec checks every scene without the emulator.
const run = dryRun(REPLAY_NUMBERS, BARS_SEED)

describe('dryRun', () => {
  it('names the thirteen scenes of the five bars', () => {
    expect(BARS_SCENES).toEqual([
      'gravityCant',
      'gravity',
      'healBlockCant',
      'healBlock',
      'disableCant',
      'disable',
      'torment',
      'disableEnd',
      'struggle',
      'sealedCant',
      'sealed',
      'unknownImprison',
      'locked',
    ])
  })

  it('holds every scene', () => {
    expect(BARS_SCENES.filter((scene) => !run.scenes.has(scene))).toEqual([])
  })

  it('has the menu bar each move the game must refuse, where Showdown bars it too', () => {
    expect(run.refusals).toEqual({
      gravity: { menu: 'Gravity', showdown: 'Gravity' },
      healBlock: { menu: 'Heal Block', showdown: 'Heal Block' },
      disable: { menu: 'Disable', showdown: 'Disable' },
      torment: { menu: 'Torment', showdown: 'Torment' },
      sealed: { menu: 'Imprison', showdown: 'Imprison' },
      unknownImprison: { menu: undefined, showdown: 'Imprison' },
    })
  })

  it('has the menu leave the move free again once Disable ends', () => {
    expect(run.disabledAfterEnd).toBeUndefined()
  })

  it('has every move barred at the Struggle', () => {
    expect(run.struggle).toEqual(['Torment'])
  })

  it('bars the move of the lock, and takes another pick for it', () => {
    expect(run.locked).toEqual({ menu: 'Torment', picked: 'Earthquake', choice: 'move 1' })
  })

  it('logs the line that a move was barred in the turn each of the four bars lands', () => {
    expect(run.cants).toEqual({
      gravityCant: '|cant|p1a: Blissey|move: Gravity|Splash',
      healBlockCant: '|cant|p1a: Blissey|move: Heal Block|Soft-Boiled',
      disableCant: '|cant|p1a: Blissey|Disable|Seismic Toss',
      sealedCant: '|cant|p1a: Blissey|move: Imprison|Seismic Toss',
    })
  })

  it('turns every pick of the game into the choice Showdown takes', () => {
    expect(run.mismatches).toEqual([])
    expect(run.refusedPicks).toEqual([])
  })

  it('ends within 22 turns', () => {
    expect(run.turns).toBeLessThanOrEqual(22)
    expect(run.turns).toBeGreaterThanOrEqual(15)
  })

  it('plays the same battle each time', () => {
    const untimed = (log: string) => log.replace(/\|t:\|\d+\n/g, '')
    expect(untimed(dryRun(REPLAY_NUMBERS, BARS_SEED).log)).toBe(untimed(run.log))
  })

  it('finds its seed', () => {
    expect(seedWithEveryScene(REPLAY_NUMBERS, BARS_SEED, 22, { tries: 1 })).toBe(BARS_SEED)
  })
})

describe('BarsRun', () => {
  // Scene: at each menu the live run reads both parties from main RAM and compares them with the
  // backend's: the backend must build the battle so far.
  it('has the backend build the battle at each of its menus', () => {
    const live = new BarsRun(BARS_SEED)
    let menus = 0
    for (let act = live.next(); act !== undefined; act = live.next()) {
      const { request, near } = live.orders(REPLAY_NUMBERS)
      expect(near).toHaveLength(request.length)
      for (const refusal of act.refusals) {
        if (refusal.by === 'showdown') expect(live.send(refusal.choice)).toBe(false)
      }
      expect(live.send(act.option.choice)).toBe(true)
      menus += 1
    }
    expect(menus).toBeGreaterThanOrEqual(15)
  })
})

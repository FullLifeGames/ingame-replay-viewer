import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { clientOf, monIdOf } from '../src/gen5/backend/slots'
import { dryRun, LIVE_SEED, LiveRun, SCENES } from './gen5-live-battle'

// Scene: the live run plays a simulated battle in Black 2, the player's picks made in the game's
// menus (#177). The dry mode plays the same battle without the emulator.
describe('dryRun', () => {
  const run = dryRun(LIVE_SEED)

  it('holds every scene the live run must show', () => {
    expect(SCENES.filter((scene) => !run.scenes.has(scene))).toEqual([])
  })

  it('ends with a winner in about 25 turns', () => {
    expect(run.log).toMatch(/\n\|win\|p[12]\n/)
    expect(run.turns).toBeGreaterThanOrEqual(15)
    expect(run.turns).toBeLessThanOrEqual(35)
  })

  it('plays the same battle each time', () => {
    const untimed = (log: string) => log.replace(/\|t:\|\d+\n/g, '')
    expect(untimed(dryRun(LIVE_SEED).log)).toBe(untimed(run.log))
  })

  it('names the scenes a seed lacks', () => {
    const other = dryRun(LIVE_SEED + 1)
    expect(other.scenes.size).toBeGreaterThan(0)
    expect(other.acts).toBeGreaterThan(0)
  })
})

describe('LiveRun', () => {
  // Scene: at the battle's first menu, the run reads both parties from main RAM and compares them.
  it('gives both parties in the order the game holds at the first menu', () => {
    const live = new LiveRun(LIVE_SEED)
    const { request, near, far } = live.orders(REPLAY_NUMBERS)
    expect(request).toEqual(['Starmie', 'Ferrothorn', 'Scizor', 'Conkeldurr', 'Garchomp', 'Keldeo'])
    const { monIds, single } = REPLAY_NUMBERS.battle
    const ids = (side: 'near' | 'far') =>
      [0, 1, 2, 3, 4, 5].map((slot) => monIdOf(monIds, clientOf(single, side), slot))
    expect(near).toEqual(ids('near'))
    expect(far).toEqual(ids('far'))
  })

  // Scene: the battle's first menu stands open, and the Showdown tab chooses (D6).
  it('lets the Showdown tab choose turn 1', () => {
    const live = new LiveRun(LIVE_SEED)
    const act = live.next()
    expect(act?.kind).toBe('close')
  })

  // Scene: after the end, a reload sends the battle again with an earlier line changed.
  it('doctors one line of an earlier turn', () => {
    const live = new LiveRun(LIVE_SEED)
    for (let act = live.next(); act !== undefined; act = live.next()) {
      live.send(act.kind === 'late' ? act.instead.choice : act.option.choice)
    }
    const doctored = live.doctored()
    expect(doctored.startsWith('|init|battle\n')).toBe(true)
    const lines = (text: string) => text.split('\n').filter((line) => line.startsWith('|-damage|'))
    const before = lines(live.game.live.p1.log)
    const after = lines(doctored)
    expect(after.filter((line, i) => line !== before[i])).toHaveLength(1)
  })
})

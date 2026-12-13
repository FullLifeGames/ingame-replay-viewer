import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { clientOf, monIdOf } from '../src/gen5/backend/slots'
import {
  ALIKE_SCENES,
  ALIKE_SEED,
  dryRun,
  LIVE_SEED,
  LiveRun,
  SCENES,
  seedWithEveryScene,
} from './gen5-live-battle'

// Scene: the live run plays a simulated battle in Black 2, the player's picks made in the game's
// menus (#177). The dry mode plays the same battle without the emulator.
describe('dryRun', () => {
  const run = dryRun(REPLAY_NUMBERS, LIVE_SEED)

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
    expect(untimed(dryRun(REPLAY_NUMBERS, LIVE_SEED).log)).toBe(untimed(run.log))
  })

  it('names the scenes a seed lacks', () => {
    const other = dryRun(REPLAY_NUMBERS, LIVE_SEED + 1)
    expect(other.scenes.size).toBeGreaterThan(0)
    expect(other.acts).toBeGreaterThan(0)
  })
})

// Scene: the player's team holds two Garchomps, which the game's Species Clause would refuse, and a
// Zoroark; Black 2 plays both and shows Zoroark's disguise and its end (#199, `--alike`).
describe('dryRun with two alike and a Zoroark', () => {
  const run = dryRun(REPLAY_NUMBERS, ALIKE_SEED, true)

  it('holds every scene of the single and the three more', () => {
    expect(ALIKE_SCENES.filter((scene) => !run.scenes.has(scene))).toEqual([])
    expect(ALIKE_SCENES).toEqual(expect.arrayContaining([...SCENES, 'alike', 'disguise']))
  })

  it('ends with a winner in the time the run has', () => {
    expect(run.log).toMatch(/\n\|win\|p[12]\n/)
    expect(run.turns).toBeLessThanOrEqual(30)
  })

  it('sends in both Garchomps and the Zoroark', () => {
    const sent = [...run.log.matchAll(/\n\|(?:switch|drag)\|p1a: ([^|]*)\|/g)].map((m) => m[1])
    expect(sent.filter((name) => name === 'Garchomp').length).toBeGreaterThanOrEqual(2)
    expect(run.log).toMatch(/\n\|-end\|p1a: Zoroark\|Illusion/)
  })

  it('finds its seed, and the single’s seed stays the single’s', () => {
    expect(seedWithEveryScene(REPLAY_NUMBERS, ALIKE_SEED, 30, { tries: 1, alike: true })).toBe(
      ALIKE_SEED,
    )
    expect(seedWithEveryScene(REPLAY_NUMBERS, LIVE_SEED, 35, { tries: 1 })).toBe(LIVE_SEED)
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

import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { commandFor, NO_RELAY, RELAY_VERSION } from '../src/live/relay'
import { doubleKeys, doubleTaps } from './gen5-live-double'
import {
  LIVE_ROOM,
  DOUBLE_SCENES,
  DOUBLE_SEED,
  doubleSeed,
  dryDouble,
  DoubleRun,
} from './gen5-live-double-battle'

/** The turns the live double run's battle may take: a turn costs about three minutes. */
const TURNS = 16

// Scene: the live double run plays a simulated double in Black 2, both Pokémon's picks made in the
// game's menus (#199). The dry mode plays the same battle without the emulator.
describe('dryDouble', () => {
  const run = dryDouble(REPLAY_NUMBERS, DOUBLE_SEED)

  it('holds every scene the live double run must show', () => {
    expect(DOUBLE_SCENES.filter((scene) => !run.scenes.has(scene))).toEqual([])
  })

  // Scene: one menu in three goes by touch; the keys have to meet each target plate, as the
  // run's keys have met only the upper left so far.
  it('presses each of the four target plates by keys, walks to three of them, and taps some', () => {
    expect(run.plates.keys).toEqual([0, 1, 2, 3])
    expect(run.plates.walked).toEqual([1, 2, 3])
    expect(run.plates.taps.length).toBeGreaterThan(0)
  })

  // Scene: Zoroark stands fifth with Blissey behind it, so the game disguises it as Blissey and
  // plays the end of the disguise; the backend says so, with no row for either line.
  it('counts the disguise and its end by what the backend returns', () => {
    expect(run.scenes.has('disguise')).toBe(true)
    expect(run.scenes.has('disguiseEnd')).toBe(true)
  })

  it('ends with a winner within the turns the run has time for', () => {
    expect(run.log).toMatch(/\n\|win\|p[12]\n/)
    expect(run.turns).toBeGreaterThanOrEqual(6)
    expect(run.turns).toBeLessThanOrEqual(TURNS)
  })

  it('plays the same battle each time', () => {
    const untimed = (log: string) => log.replace(/\|t:\|\d+\n/g, '')
    expect(untimed(dryDouble(REPLAY_NUMBERS, DOUBLE_SEED).log)).toBe(untimed(run.log))
  })

  it('finds the seed again, and names the scenes another seed lacks', () => {
    expect(doubleSeed(REPLAY_NUMBERS, DOUBLE_SEED, TURNS, 1)).toBe(DOUBLE_SEED)
    expect(doubleSeed(REPLAY_NUMBERS, DOUBLE_SEED, 1, 1)).toBeUndefined()
  })
})

describe('DoubleRun', () => {
  // Scene: at the first menu, the run reads both parties and compares them.
  it('gives both parties in the order the game holds at the first menu', () => {
    const live = new DoubleRun(DOUBLE_SEED)
    const { request, near, far } = live.orders(REPLAY_NUMBERS)
    expect(request).toEqual(['Electrode', 'Golem', 'Weezing', 'Forretress', 'Zoroark', 'Blissey'])
    expect(near).toHaveLength(6)
    expect(far).toHaveLength(6)
  })

  it('holds two members at level 50, which the party list prints', () => {
    const { request } = new DoubleRun(DOUBLE_SEED).game.live.p1
    const levels = (request?.side?.pokemon ?? []).map(({ details }) => details)
    expect(levels.filter((details) => details.includes(', L50,')).length).toBe(2)
  })

  it('lets the Showdown tab choose turn 1, and once more from turn 4', () => {
    const live = new DoubleRun(DOUBLE_SEED)
    const kinds: string[] = []
    for (let act = live.next(); act !== undefined; act = live.next()) {
      kinds.push(`${String(live.turn())}:${act.kind}`)
      live.send(act.option.choice)
    }
    expect(kinds[0]).toBe('1:close')
    const later = kinds
      .filter((kind) => kind.endsWith('close'))
      .map((kind) => Number(kind.split(':')[0]))
    expect(later[1]).toBeGreaterThanOrEqual(4)
    expect(kinds.filter((kind) => kind.endsWith('close'))).toHaveLength(2)
  })

  // Scene: each act's choice passes the relay as the page's answer, and the game's keys and taps
  // exist for it.
  it('answers every act with a choice the relay takes and keys the game can press', () => {
    const live = new DoubleRun(DOUBLE_SEED)
    let press = 0
    for (let act = live.next(); act !== undefined; act = live.next()) {
      const request = live.game.live.p1.request
      const rqid = request?.rqid ?? 0
      const choice = `${act.option.choice}|${String(rqid)}`
      const open = { room: LIVE_ROOM, mine: true, requestId: rqid, press }
      const value = { version: RELAY_VERSION, room: LIVE_ROOM, press: press + 1, choice }
      expect(commandFor({ ...NO_RELAY, ...open }, value).command?.text).toBe(`/choose ${choice}`)
      press += 1
      if (act.kind === 'pick') {
        // A forced list goes by taps alone.
        expect(doubleKeys(act.menu, act.option.game).length > 0).toBe(act.menu === 'turn')
        expect(doubleTaps(act.menu, act.option.game).length).toBeGreaterThan(0)
      }
      live.send(act.option.choice)
    }
  })

  // Scene: Golem's Ally Switch at turn 4. The run counts a scene of the log, and films it, only when
  // `shown` names it, so each scene that no pick counts has to stand there.
  it('names each scene that the log alone shows, the swap among them', () => {
    const live = new DoubleRun(DOUBLE_SEED)
    const counted = new Set<string>(['firstClose', 'close', 'winner'])
    for (let act = live.next(); act !== undefined; act = live.next()) {
      if (act.kind === 'pick') for (const scene of act.scenes) counted.add(scene)
      live.send(act.option.choice)
      live.endScenes(REPLAY_NUMBERS)
    }
    expect(live.shown()).toEqual(DOUBLE_SCENES.filter((scene) => !counted.has(scene)))
  })

  // Scene: after the end, a reload sends the battle again with an earlier line changed.
  it('doctors one line of an earlier turn', () => {
    const live = new DoubleRun(DOUBLE_SEED)
    for (let act = live.next(); act !== undefined; act = live.next()) live.send(act.option.choice)
    const doctored = live.doctored()
    const lines = (text: string) => text.split('\n').filter((line) => line.startsWith('|-damage|'))
    const before = lines(live.game.live.p1.log)
    expect(lines(doctored).filter((line, i) => line !== before[i])).toHaveLength(1)
  })
})

import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { commandFor, NO_RELAY, RELAY_VERSION } from '../src/live/relay'
import { TARGETS_SCENES } from './gen5-live-targets-acts'
import { dryTargets, LIVE_ROOM, TARGETS_SEED, TargetsRun } from './gen5-live-targets-battle'
import { doubleKeys, doubleTaps } from './gen5-live-double'

// Scene: the live run of the targets (#230, `--targets`), a short simulated double: a near Mew with
// Me First beside a Dusclops whose Curse is a Ghost's, against two that cannot hurt the Dusclops.
// At one menu the run taps RUN and declines its question. The dry mode plays the battle in
// @pkmn/sim, so a spec checks every scene without the emulator.
const run = dryTargets(REPLAY_NUMBERS, TARGETS_SEED)

describe('dryTargets', () => {
  it('names the three scenes', () => {
    expect(TARGETS_SCENES).toEqual(['runQuestion', 'meFirst', 'curse'])
  })

  it('holds every scene within four or five turns', () => {
    expect(TARGETS_SCENES.filter((scene) => !run.scenes.has(scene))).toEqual([])
    expect(run.acts.length).toBeGreaterThanOrEqual(4)
    expect(run.acts.length).toBeLessThanOrEqual(5)
  })

  // Scene: Me First aims at a foe alone, a Ghost's Curse at either foe or the ally, and each
  // target screen is met with a pick that is not the plate the screen starts on.
  it('offers the two target screens their plates, and picks both foes with each move', () => {
    expect(run.offered).toEqual({ meFirst: [0, 1], curse: [0, 1, 2] })
    expect(run.aimed).toEqual({ meFirst: [1, 2], curse: [1, 2] })
  })

  it('lands both moves where the picks aim them', () => {
    expect(run.log).toContain('|move|p1a: Mew|Me First|p2b: Blissey')
    expect(run.log).toContain('|move|p1a: Mew|Me First|p2a: Snorlax')
    expect(run.log).toContain('|-start|p2a: Snorlax|Curse|[of] p1b: Dusclops')
    expect(run.log).toContain('|-start|p2b: Blissey|Curse|[of] p1b: Dusclops')
  })

  it('keeps every Pokémon in front, so that no turn asks for another screen', () => {
    expect(run.log).not.toContain('\n|faint|')
    expect(run.refused).toEqual([])
  })
})

describe('TargetsRun', () => {
  it('asks for RUN at one menu, the second', () => {
    expect(run.acts.map(({ askRun }) => askRun)).toEqual([false, true, false, false])
  })

  // Scene: at each menu the live run reads both parties from main RAM and compares them with the
  // backend's, and each act's choice passes the relay as the page's answer.
  it('has the backend build each menu, with a choice the relay takes and keys for it', () => {
    const live = new TargetsRun(TARGETS_SEED)
    let press = 0
    for (let act = live.next(); act !== undefined; act = live.next()) {
      const { request, near } = live.orders(REPLAY_NUMBERS)
      expect(near).toHaveLength(request.length)
      const rqid = live.game.live.p1.request?.rqid ?? 0
      const choice = `${act.option.choice}|${String(rqid)}`
      const open = { room: LIVE_ROOM, mine: true, requestId: rqid, press }
      const value = { version: RELAY_VERSION, room: LIVE_ROOM, press: press + 1, choice }
      expect(commandFor({ ...NO_RELAY, ...open }, value).command?.text).toBe(`/choose ${choice}`)
      press += 1
      expect(doubleKeys(act.menu, act.option.game).length).toBeGreaterThan(0)
      expect(doubleTaps(act.menu, act.option.game).length).toBeGreaterThan(0)
      expect(live.send(act.option.choice)).toBe(true)
    }
  })
})

import { describe, expect, it } from 'vitest'

import { gen5Ability } from '../src/gen5/backend/names'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import { commandFor, NO_RELAY, RELAY_VERSION } from '../src/live/relay'
import { TARGETS_SCENES } from './gen5-live-targets-acts'
import { LIVE_ROOM, TARGETS_SEED, TargetsRun } from './gen5-live-targets-battle'
import { dryTargets } from './gen5-live-targets-dry'
import { doubleKeys, doubleTaps } from './gen5-live-double'

// Scene: the live run of the targets (#230, `--targets`), a short simulated double: a near Mew with
// Me First beside a Dusclops whose Curse is a Ghost's, against two that cannot hurt the Dusclops.
// At one menu the run taps RUN, which Black 2 refuses. The dry mode plays the battle in
// @pkmn/sim, so a spec checks every scene without the emulator.
// Four more turns show #272 and Transform's picture in a double: the Mew uses Transform on the right
// foe as a Ditto comes in on the left and takes the Dusclops's picture, the Ditto leaves and comes
// back, and the Mew picks its copied moves. Each Imposter opens a pop-up, the second one too.
const run = dryTargets(REPLAY_NUMBERS, TARGETS_SEED)
const menu = (turn: number) => run.menus[turn - 1]

describe('dryTargets', () => {
  it('names the scenes', () => {
    expect(TARGETS_SCENES).toEqual([
      'runRefused',
      'meFirst',
      'curse',
      'firstPopup',
      'twoPictures',
      'copiedMenu',
      'secondPopup',
    ])
  })

  it('holds every scene within eight turns', () => {
    expect(TARGETS_SCENES.filter((scene) => !run.scenes.has(scene))).toEqual([])
    expect(run.acts.length).toBe(8)
  })

  // Scene: the Ditto takes the Dusclops's picture and the Mew a foe's, in one round.
  it('has both near and far copies transformed where the simulator has them', () => {
    expect(menu(5)?.transformed).toEqual([false, false, false, false])
    expect(menu(6)?.transformed).toEqual([true, false, true, false])
    expect(menu(7)?.transformed).toEqual([true, false, false, false])
    expect(menu(8)?.transformed).toEqual([true, false, true, false])
    expect(run.mismatches).toEqual([])
  })

  it("has the menu hold the Mew's own moves first, then the copied ones", () => {
    expect(menu(5)?.moves).toContain('Transform 16/16')
    expect(menu(6)?.moves).toEqual(['Seismic Toss 5/5', 'Soft-Boiled 5/5'])
    expect(menu(7)?.moves).toEqual(['Seismic Toss 5/5', 'Soft-Boiled 4/5'])
    expect(menu(8)?.moves).toEqual(['Seismic Toss 4/5', 'Soft-Boiled 4/5'])
  })

  // Scene: the game drops an ability as its Pokémon leaves (#272): the Ditto's second pop-up, at
  // its second stay, holds Imposter again, and each is followed by the copied Pressure.
  it("holds the ability each of the foe's four pop-ups names", () => {
    const names = ['Imposter', 'Pressure', 'Imposter', 'Pressure']
    expect(run.popups).toEqual(names.map((name) => gen5Ability(name)))
  })

  it('films the rounds that open the two pop-ups', () => {
    expect(run.acts.map(({ popup }) => popup ?? '')).toEqual([
      ...['', '', '', ''],
      ...['firstPopup', '', 'secondPopup', ''],
    ])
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
    const second = run.acts.map((_, i) => i === 1)
    expect(run.acts.map(({ tapRun }) => tapRun)).toEqual(second)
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

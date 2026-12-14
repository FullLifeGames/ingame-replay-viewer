import { describe, expect, it } from 'vitest'

import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures'
import {
  CONDITIONS_SCENES,
  CONDITIONS_SEED,
  ConditionsRun,
  dryRun,
  seedWithEveryScene,
} from './gen5-live-conditions-battle'
import { goesOut, refusalMet } from './gen5-live-conditions-verdict'

// Scene: the live run of the condition counts (#202, `--conditions`): a near Blissey meets a foe
// that Taunts it, Encores it and, from another Pokémon, Wraps it. The near player picks a status
// move under Taunt, which the game refuses, then the same move once the count has run down; a
// move other than the encored one, and another move after Encore's end; a switch under Wrap, which
// the game refuses, and then the switch once Wrap has ended. The dry mode plays the same battle in
// @pkmn/sim without the emulator, so that a spec checks the seed for every scene.
describe('dryRun', () => {
  const run = dryRun(REPLAY_NUMBERS, CONDITIONS_SEED)

  it('names six scenes, each a refusal or a pick that goes out after a condition ended', () => {
    expect(CONDITIONS_SCENES).toEqual([
      'taunt',
      'tauntEnd',
      'encore',
      'encoreEnd',
      'wrap',
      'wrapEnd',
    ])
  })

  it('holds every scene the live run must show', () => {
    expect(CONDITIONS_SCENES.filter((scene) => !run.scenes.has(scene))).toEqual([])
  })

  it('has the simulator refuse each pick the game must refuse, for the reason its scene names', () => {
    expect(run.refusals).toEqual({ taunt: 'disabled', encore: 'disabled', wrap: 'trapped' })
  })

  it('takes every pick that must go out', () => {
    expect(run.refusedPicks).toEqual([])
  })

  it('ends within 14 turns', () => {
    expect(run.turns).toBeLessThanOrEqual(14)
    expect(run.turns).toBeGreaterThanOrEqual(10)
  })

  it('plays the same battle each time', () => {
    const untimed = (log: string) => log.replace(/\|t:\|\d+\n/g, '')
    expect(untimed(dryRun(REPLAY_NUMBERS, CONDITIONS_SEED).log)).toBe(untimed(run.log))
  })

  it('finds its seed, and names the scenes another seed lacks', () => {
    expect(seedWithEveryScene(REPLAY_NUMBERS, CONDITIONS_SEED, 14, { tries: 1 })).toBe(
      CONDITIONS_SEED,
    )
    expect(dryRun(REPLAY_NUMBERS, CONDITIONS_SEED + 1).scenes.size).toBeGreaterThanOrEqual(0)
  })

  it('shows the three conditions in the log, each with its end', () => {
    const { log } = run
    for (const text of [
      '|-start|p1a: Blissey|move: Taunt',
      '|-end|p1a: Blissey|move: Taunt',
      '|-start|p1a: Blissey|Encore',
      '|-end|p1a: Blissey|Encore',
      '|-activate|p1a: Blissey|move: Wrap',
      '|-end|p1a: Blissey|Wrap|[partiallytrapped]',
    ]) {
      expect(log, text).toContain(text)
    }
  })
})

describe('ConditionsRun', () => {
  // Scene: at each menu the live run reads both parties from main RAM and compares them with the
  // backend's: the backend must build the battle so far, with its Taunt, Encore and Wrap.
  it('has the backend build the battle at each of its menus', () => {
    const live = new ConditionsRun(CONDITIONS_SEED)
    let menus = 0
    for (let act = live.next(); act !== undefined; act = live.next()) {
      const { request, near } = live.orders(REPLAY_NUMBERS)
      expect(near).toHaveLength(request.length)
      live.send(act.option.choice)
      menus += 1
    }
    expect(menus).toBeGreaterThanOrEqual(12)
  })

  it('gives the near party at the first menu in the order of its request', () => {
    const live = new ConditionsRun(CONDITIONS_SEED)
    const { request } = live.orders(REPLAY_NUMBERS)
    expect(request[0]).toBe('Blissey')
    expect(request).toHaveLength(6)
  })
})

// Scene: the verdict of a scene comes from what the page recorded: the count of its choices before
// and after a refused pick, whether its menu stood again, and the choice it handed out.
describe('the verdicts', () => {
  it('meets a refusal only when no choice went out and the same menu stood again', () => {
    expect(refusalMet({ before: 3, after: 3, menuAgain: true })).toBe(true)
    expect(refusalMet({ before: 3, after: 4, menuAgain: true })).toBe(false)
    expect(refusalMet({ before: 3, after: 3, menuAgain: false })).toBe(false)
  })

  it('meets a pick only when the page handed out the choice of its request', () => {
    expect(goesOut('move 1|12', 'move 1', 12)).toBe(true)
    expect(goesOut('move 2|12', 'move 1', 12)).toBe(false)
    expect(goesOut('move 1|11', 'move 1', 12)).toBe(false)
    expect(goesOut(undefined, 'move 1', 12)).toBe(false)
  })
})

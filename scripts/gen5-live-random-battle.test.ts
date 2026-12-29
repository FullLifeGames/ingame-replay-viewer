import { describe, expect, it } from 'vitest'

import { faultsOf, randomPage, timeline } from '../src/web/gen5/live-joins-testing'
import { NUMBERS } from '../src/web/gen5/live-scenery-testing'
import { planNames } from '../src/web/gen5/live-testing'
import { PracticeBattle } from './gen5-live-practice-picks'
import { LIVE_ROOM, RandomRun, scenesIn, scenesOf, type TeamName } from './gen5-live-random-battle'
import { seedOf } from './gen5-live-run'

/** The page hears the run's battle and ends its runs until a menu waits or none follows. */
async function dry(team: TeamName, late = 0) {
  const run = new RandomRun(team, late)
  const page = await randomPage(undefined, { teams: run.teams, seed: seedOf(run.seed) })
  let fed = 0
  const feed = () => {
    for (const text of run.game.messages.p1.slice(fed)) page.live.receive(LIVE_ROOM, text)
    fed = run.game.messages.p1.length
  }
  const settle = () => {
    for (let i = 0; i < 12 && page.live.progress().phase !== 'menu'; i += 1) {
      const queued = page.plans.length
      const waits = planNames(page.plans.at(-1)).includes('until pick')
      if (waits) page.atPick()
      else page.end()
      if (!waits && page.plans.length === queued) return
    }
  }
  feed()
  const held = [...Array(run.foes(NUMBERS).shown.length).keys()]
  page.live.picked(() => undefined)
  page.end()
  const orders: number[] = []
  for (let act = run.next(); act !== undefined; act = run.next()) {
    feed()
    settle()
    orders.push(run.orders(NUMBERS).far.length)
    run.send(act.option.choice)
    feed()
  }
  settle()
  return { run, page, held, orders, steps: timeline({ game: run.game, plans: page.plans }) }
}

describe('the scripted Random Battles of the live run (#269)', () => {
  it.each(['fox', 'main'] as const)('plays each scene of the %s team', async (team) => {
    const { run, page, held, orders, steps } = await dry(team)
    const seen = scenesIn(run.game.live.p1.log)
    expect(scenesOf(team, false).filter((scene) => !seen.has(scene))).toEqual([])
    expect(page.live.progress().stopped).toBeUndefined()
    expect(faultsOf(steps, held)).toEqual([])
    expect(steps.filter((step) => step.startsWith('join')).length).toBeGreaterThan(1)
    expect(new Set(orders)).toEqual(new Set([6]))
  })

  // Scene: the page comes at turn 3, and a foe shows while the game boots.
  it('writes a foe that shows during the boot of a late start before the jump', async () => {
    const { run, page, held, steps } = await dry('fox', 3)
    expect(held.length).toBeGreaterThan(1)
    expect(run.game.messages.p1[0]).toContain('|init|battle')
    expect(page.live.progress().stopped).toBeUndefined()
    expect(steps[0]).toBe(`join ${String(held.length)}`)
    expect(faultsOf(steps, held)).toEqual([])
  })

  it('gives the practice run’s battle of a Random Battle both parties', () => {
    const run = new RandomRun('fox')
    const battle = PracticeBattle.ready(run.game.messages.p1, LIVE_ROOM)
    battle?.update(run.game.messages.p1)
    expect(battle?.orders(NUMBERS).far).toHaveLength(6)
  })
})

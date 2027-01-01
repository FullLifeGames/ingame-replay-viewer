// The picture walk in live play (#273): one press takes a small picture of each place that has
// none, under a cover, while the game stands at its menu or its client is idle. Each place goes in
// with a pose, and the battle's scenery comes back before the cover goes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { entryRun } from '../../gen5/replay-run'
import type { scenerySteps } from '../../gen5/scenery'
import { PICK_WAITS } from '../practice/live-said'
import { MENU_FRAMES } from './live-pictures'
import {
  listTeams,
  ONE,
  THREE,
  TWO,
  WAIT_TEAMS,
  walkAtMenu,
  walkPage,
} from './live-pictures-testing'
import { entered, FIGHT, ROOM_ID } from './live-scenery-testing'

vi.mock('../../gen5/replay-run', async (original) => {
  const run = await original<{ entryRun: typeof entryRun }>()
  return { ...run, entryRun: vi.fn(run.entryRun) }
})
vi.mock('../../gen5/scenery', async (original) => {
  const scenery = await original<{ scenerySteps: typeof scenerySteps }>()
  return { ...scenery, scenerySteps: vi.fn(scenery.scenerySteps) }
})

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

const posed = (name: string) => `posed ${name}`
/** The battle's own scenery, brought back with no fade and no pose. */
const back = () => `bare ${String(entered())}`

/** The walk's three places with the menu open, each with its picture. */
async function threeAtMenu(page: Awaited<ReturnType<typeof walkAtMenu>>) {
  await page.begin()
  for (const byte of [11, 12, 13]) {
    page.pose()
    await page.come(byte)
  }
}

describe.each([
  ['both screens', false],
  ['the top screen alone', true],
])('a walk at the open menu, with %s', (_, elsewhere) => {
  it('covers the game, poses each place, brings the battle’s scenery back and lifts', async () => {
    const page = await walkAtMenu({ elsewhere })
    const { rqid } = page.live.progress()
    await threeAtMenu(page)
    expect(page.walk().walk()).toBe('returning')
    expect(page.saves()).toBe(0)
    page.atPick()
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO), posed(THREE), back(), 'lift'])
    expect(page.kept()).toEqual([
      [ONE, 11],
      [TWO, 12],
      [THREE, 13],
    ])
    expect(page.saves()).toBe(1)
    expect(page.walk().walk()).toBe('off')
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'turn', rqid })
    page.pick(FIGHT)
    expect(page.live.choices()).toEqual([{ press: 1, choice: `move 1|${String(rqid)}` }])
  })
})

describe('a place of the walk', () => {
  it('gets its picture once the pose stands, and the next one waits for it', async () => {
    const page = await walkAtMenu()
    await page.begin()
    expect(page.asks()).toBe(1)
    page.until('posed')
    expect(page.asks()).toBe(1)
    page.until('scenery-done')
    expect(page.asks()).toBe(2)
    page.atPick()
    expect(page.story()).toEqual(['cover', posed(ONE)])
    await page.come()
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO)])
  })

  // Scene: the last place is the one the battle stands in. Right after a pose the game draws one
  // frame more without the Pokémon, as the run in the battle room showed, so a change with no pose
  // still comes before the cover goes.
  it('is posed where it stands already, and the battle’s scenery comes back all the same', async () => {
    const page = await walkAtMenu({ chosen: ONE, missing: [ONE] })
    await page.begin()
    page.pose()
    await page.come()
    expect(page.story()).toEqual(['cover', posed(ONE), `bare ${ONE}`])
    page.atPick()
    expect(page.story().slice(3)).toEqual(['lift'])
  })

  it('leaves the phase and the menu as they are for the page’s lines', async () => {
    const page = await walkAtMenu()
    expect(page.live.progress().pictures).toBeUndefined()
    page.walk().start()
    const held = { phase: 'playing', menu: 'turn', pictures: true }
    expect(page.walk().walk()).toBe('covering')
    expect(page.live.progress()).toMatchObject(held)
    await page.come()
    expect(page.live.progress()).toMatchObject(held)
    page.pose()
    expect(page.live.progress()).toMatchObject(held)
  })
})

// Scene: the game shows the text once more soon after it opens a menu, also in a pose.
describe('a walk pressed as the menu opens', () => {
  it('changes nothing until the menu has stood for a while', async () => {
    const page = await walkPage()
    page.end()
    page.atPick()
    await page.begin()
    page.frames(MENU_FRAMES - 1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(page.walk().walk()).toBe('covering')
    expect(page.story()).toEqual(['cover'])
    page.frames(1)
    await vi.advanceTimersByTimeAsync(5000)
    expect(page.story()).toEqual(['cover', posed(ONE)])
  })

  it('counts from the menu, not from a change of the scenery at it', async () => {
    const page = await walkAtMenu()
    page.live.scenery.choose(THREE)
    page.atPick()
    await page.begin()
    expect(page.story()).toEqual(['cover', posed(ONE)])
  })
})

describe('a walk with the client idle', () => {
  it('keeps the line that says the wait for the other player', async () => {
    const page = await walkPage({ teams: WAIT_TEAMS, missing: [ONE, TWO] })
    page.end()
    page.atPick()
    page.turn('move 1')
    page.end()
    page.end()
    expect(page.line()).toBe(PICK_WAITS)
    await page.begin()
    for (const name of [ONE, TWO]) {
      expect(page.story().at(-1)).toBe(posed(name))
      expect(page.line()).toBe(PICK_WAITS)
      page.poseIdle()
      expect(page.line()).toBe(PICK_WAITS)
      await page.come()
    }
    page.end()
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO), back(), 'lift'])
    expect(page.line()).toBe(PICK_WAITS)
    expect(page.live.progress().waits).toBe(true)
  })
})

describe('a press while a turn plays', () => {
  it('waits for the menu that follows the turn', async () => {
    const page = await walkAtMenu()
    page.turn('move 2')
    page.end()
    await page.begin()
    expect(page.walk().walk()).toBe('asked')
    expect(page.live.progress().pictures).toBeUndefined()
    expect(page.story()).toEqual([])
    page.stood()
    expect(page.walk().walk()).toBe('covering')
    await page.come()
    await vi.advanceTimersByTimeAsync(5000)
    expect(page.story()).toEqual(['cover', posed(ONE)])
  })

  it('starts at the turn’s end where no menu is due', async () => {
    const page = await walkPage({ teams: WAIT_TEAMS })
    page.end()
    page.atPick()
    page.turn('move 1')
    page.end()
    await page.begin()
    expect(page.story()).toEqual([])
    page.end()
    await page.come()
    expect(page.story()).toEqual(['cover', posed(ONE)])
  })

  it('lets a scenery that the player chose meanwhile go first', async () => {
    const page = await walkAtMenu()
    page.turn('move 2')
    page.end()
    await page.begin()
    page.live.scenery.choose(THREE)
    page.stood()
    expect(page.story()).toEqual([`faded ${THREE}`])
    page.atPick()
    await page.come()
    expect(page.story()).toEqual([`faded ${THREE}`, 'cover', posed(ONE)])
  })

  it('goes with "Stop" and with the battle’s end', async () => {
    const page = await walkAtMenu()
    page.turn('move 2')
    page.end()
    await page.begin()
    page.walk().stop()
    expect(page.walk().walk()).toBe('off')
    page.walk().start()
    page.game.battle.lose('p2')
    page.game.battle.sendUpdates()
    page.feed()
    expect(page.walk().walk()).toBe('off')
    expect(page.saves()).toBe(0)
  })
})

/** The fixtures' switch action: its kind 5 sits ten bits up, over the slot that comes in. */
const SWITCH = 5 * 2 ** 10 + 1

describe('a press at a party list', () => {
  it.each([
    ['after a faint', 'Explosion'],
    ['after U-turn', 'U-turn'],
  ])('waits for the next turn’s menu %s', async (_, move) => {
    const page = await walkPage({ teams: listTeams(move) })
    page.end()
    page.atPick()
    page.turn('move 1')
    page.end()
    page.end()
    page.stood()
    await page.begin()
    page.pick(SWITCH)
    expect(page.live.choices()).toHaveLength(1)
    expect(page.walk().walk()).toBe('asked')
    expect(page.story()).toEqual([])
    page.game.battle.choose('p1', 'switch 2')
    if (move === 'Explosion') page.game.battle.choose('p2', 'switch 2')
    page.game.battle.sendUpdates()
    page.feed()
    // The switch plays first, and its end opens the next turn's menu.
    page.end()
    page.stood()
    await page.come()
    await vi.advanceTimersByTimeAsync(5000)
    expect(page.story()).toEqual(['round', 'menu', 'cover', posed(ONE)])
  })
})

// Scene: the player reloads Showdown's tab, which sends the same battle again.
describe('a reload of Showdown’s tab in the middle', () => {
  it('leaves the walk on', async () => {
    const page = await walkAtMenu()
    await page.begin()
    page.pose()
    page.live.rejoin(ROOM_ID, page.game.live.p1)
    expect(page.walk().walk()).toBe('on')
    await page.come()
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO)])
  })
})

// Scene: the player tries a switch on Showdown that it refuses, and Showdown asks again.
describe('a new request for the same pick in the middle', () => {
  it('leaves the walk on, and the pick after it answers that request', async () => {
    const page = await walkAtMenu({ missing: [ONE] })
    await page.begin()
    const { request } = page.game.live.p1
    const rqid = (request?.rqid ?? 0) + 1
    page.live.receive(ROOM_ID, `|request|${JSON.stringify({ ...request, rqid })}`)
    expect(page.walk().walk()).toBe('on')
    page.pose()
    await page.come()
    page.atPick()
    expect(page.story()).toEqual(['cover', posed(ONE), back(), 'lift'])
    page.pick(FIGHT)
    expect(page.live.choices()).toEqual([{ press: 1, choice: `move 1|${String(rqid)}` }])
  })
})

describe('a press that no walk can follow', () => {
  it('does nothing before the battle runs', async () => {
    const page = await walkPage()
    page.walk().start()
    expect(page.walk().walk()).toBe('off')
  })

  it('does nothing with every picture there, or a second time', async () => {
    const page = await walkAtMenu({ missing: [] })
    page.walk().start()
    expect(page.walk().walk()).toBe('off')
    const other = await walkAtMenu()
    await other.begin()
    other.walk().start()
    expect(other.story()).toEqual(['cover', posed(ONE)])
  })
})

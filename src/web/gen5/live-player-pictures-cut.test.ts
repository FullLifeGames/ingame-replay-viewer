// The picture walk in live play cut short (#273): by the battle that goes on, its last message
// included, by "Stop", by a scenery that the player chooses, and by a picture or a run that fails.
// The battle's scenery always comes back before anything else plays.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { entryRun } from '../../gen5/replay-run'
import type { scenerySteps } from '../../gen5/scenery'
import { PICTURE_WAIT_MS } from './live-pictures'
import { LOOKS, ONE, THREE, TWO, WAIT_TEAMS, walkAtMenu, walkPage } from './live-pictures-testing'
import { BEACH, entered, FIGHT } from './live-scenery-testing'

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
const back = () => `bare ${String(entered())}`

/** The page at its menu with the second place on its way. */
async function atSecond(more: Parameters<typeof walkAtMenu>[0] = {}) {
  const page = await walkAtMenu(more)
  await page.begin()
  page.pose()
  await page.come()
  expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO)])
  return page
}

/** The same with the client idle: the player's pick is made, the other one's is not. */
async function idleAtSecond() {
  const page = await walkAtMenu()
  page.pick(FIGHT)
  await page.begin()
  page.poseIdle()
  await page.come()
  expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO)])
  return page
}

describe.each([
  ['both screens', false],
  ['the top screen alone', true],
])('a turn that arrives in the middle, with %s', (_, elsewhere) => {
  // Scene: the player picks among Showdown's own buttons while the game takes pictures.
  it('closes the menu, brings the scenery back and plays, then the cover goes', async () => {
    const page = await atSecond({ elsewhere })
    page.turn('move 2')
    expect(page.walk().walk()).toBe('returning')
    page.pose()
    page.end()
    page.end()
    expect(page.story().slice(3)).toEqual(['close', back(), 'menu', 'lift'])
    expect(page.walk().walk()).toBe('off')
    expect(page.saves()).toBe(1)
    expect(page.live.choices()).toEqual([])
  })
})

// Scene: the room draws its bar again whenever the line above the game is written, so a line
// written while the walk's cover still counts would name the next turn's menu.
describe('the turn that a walk was cut short by', () => {
  it('never names its menu before the menu stands', async () => {
    const named: unknown[] = []
    const watched: Awaited<ReturnType<typeof atSecond>>[] = []
    const page = await atSecond({
      above: () => {
        const { menu, phase } = watched[0]?.live.progress() ?? {}
        if (menu !== undefined) named.push(phase)
      },
    })
    watched.push(page)
    page.turn('move 2')
    page.pose()
    page.end()
    page.end()
    expect(page.story().at(-1)).toBe('lift')
    expect(named).toEqual([])
  })
})

describe('a battle that goes on with the client idle', () => {
  it('brings the scenery back before the turn', async () => {
    const page = await idleAtSecond()
    page.turn('move 1')
    page.poseIdle()
    page.end()
    expect(page.story().slice(3)).toEqual([back(), 'menu', 'lift'])
  })

  it('brings it back before the line of a pick that came late', async () => {
    const page = await idleAtSecond()
    page.live.answered(1, 'late')
    page.poseIdle()
    page.end()
    expect(page.story().slice(3)).toEqual([back(), 'round', 'lift'])
  })

  it('leaves no picture of a place that it cut off', async () => {
    const page = await idleAtSecond()
    page.until('scenery-done')
    page.turn('move 1')
    await page.come()
    expect(page.kept().map(([name]) => name)).toEqual([ONE])
  })

  it('lifts the cover at once where no place came yet', async () => {
    const page = await walkAtMenu()
    page.pick(FIGHT)
    page.forget()
    page.walk().start()
    page.turn('move 1')
    await page.come()
    expect(page.story()).toEqual(['cover', 'lift', 'round'])
    expect(page.walk().walk()).toBe('off')
  })
})

describe('the battle’s last message in the middle', () => {
  it.each([
    ['at the menu', true],
    ['with the client idle', false],
  ])('plays the last turn in the battle’s own scenery, %s', async (_, menu) => {
    const page = await (menu ? atSecond() : idleAtSecond())
    page.game.battle.lose('p2')
    page.game.battle.sendUpdates()
    page.feed()
    expect(page.live.scenery.takes()).toBe('next-battle')
    if (menu) page.pose()
    else page.poseIdle()
    if (menu) page.end()
    page.end()
    const closed = menu ? ['close'] : []
    expect(page.story().slice(3)).toEqual([...closed, back(), 'round', 'lift'])
    page.end()
    expect(page.live.progress()).toMatchObject({ phase: 'ended' })
    expect(page.walk().walk()).toBe('off')
  })
})

describe('"Stop"', () => {
  it('keeps the pictures so far, and the next walk takes the rest', async () => {
    const page = await walkAtMenu({ missing: LOOKS })
    await page.begin()
    for (let place = 0; place < 4; place += 1) {
      page.pose()
      await page.come()
    }
    page.walk().stop()
    page.walk().start()
    expect(page.walk().walk()).toBe('returning')
    page.pose()
    page.atPick()
    expect(page.story().slice(5)).toEqual([posed(LOOKS[4] ?? ''), back(), 'lift'])
    expect(page.kept().map(([name]) => name)).toEqual(LOOKS.slice(0, 4))
    expect(page.saves()).toBe(1)
    await page.begin()
    expect(page.story()).toEqual(['cover', posed(LOOKS[4] ?? '')])
  })

  it('brings nothing back before the first place', async () => {
    const page = await walkAtMenu()
    page.forget()
    page.walk().start()
    page.walk().stop()
    await page.come()
    expect(page.story()).toEqual(['cover', 'lift'])
    expect(page.live.progress().pictures).toBeUndefined()
  })
})

describe('a scenery chosen in the middle', () => {
  it('comes straight, with no way over the old one', async () => {
    const page = await atSecond()
    page.live.scenery.choose(BEACH)
    page.pose()
    page.atPick()
    expect(page.story().slice(3)).toEqual([`bare ${BEACH}`, 'lift'])
    expect(page.live.progress().scenery).toBe(BEACH)
  })
})

describe('a picture that does not come', () => {
  it('is skipped after its wait, which counts from the run’s end', async () => {
    const page = await walkAtMenu()
    await page.begin()
    page.until('scenery-done')
    await vi.advanceTimersByTimeAsync(3 * PICTURE_WAIT_MS)
    page.atPick()
    await vi.advanceTimersByTimeAsync(PICTURE_WAIT_MS - 1)
    expect(page.story()).toEqual(['cover', posed(ONE)])
    await vi.advanceTimersByTimeAsync(1)
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO)])
    // It comes while the next place is on its way, and lands on neither.
    await page.come(99)
    expect(page.kept()).toEqual([])
    page.pose()
    await page.come(12)
    page.pose()
    await page.come(13)
    expect(page.kept()).toEqual([
      [TWO, 12],
      [THREE, 13],
    ])
    expect(page.saves()).toBe(0)
  })

  // The core takes one picture after another, so an ask behind a late one would show a later frame.
  it('ends the walk with the second one in a row, which is not asked for behind it', async () => {
    const page = await walkAtMenu({ missing: LOOKS })
    await page.begin()
    page.pose()
    await vi.advanceTimersByTimeAsync(PICTURE_WAIT_MS)
    page.pose()
    expect(page.asks()).toBe(2)
    page.atPick()
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO), back(), 'lift'])
    await page.come(99, 2)
    expect(page.kept()).toEqual([])
  })

  it('is skipped at once where the core refuses it', async () => {
    const page = await walkAtMenu()
    await page.begin()
    page.pose()
    await page.refuse()
    page.pose()
    await page.refuse()
    page.atPick()
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO), back(), 'lift'])
  })
})

// Scene: the browser was busy for the whole pose, and the game stands at its menu again with the
// Pokémon and the boxes back. The run then never begins its wait for the change's end
// (scenery-pose.test.ts), so the page hears of no pose.
describe('a place whose pose the page missed', () => {
  it('gets no picture, and the second one in a row ends the walk', async () => {
    const page = await walkAtMenu({ missing: LOOKS })
    await page.begin()
    page.atPick()
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO)])
    page.atPick()
    page.atPick()
    expect(page.story()).toEqual(['cover', posed(ONE), posed(TWO), back(), 'lift'])
    expect(page.asks()).toBe(1)
    expect(page.kept()).toEqual([])
  })
})

describe('a run of the walk that fails', () => {
  it('stops the play by name, and the cover goes', async () => {
    const page = await atSecond()
    page.end('failed')
    expect(page.live.progress().phase).toBe('stopped')
    expect(page.live.progress().pictures).toBeUndefined()
    expect(page.story().at(-1)).toBe('lift')
    expect(page.walk().walk()).toBe('off')
    expect(page.saves()).toBe(1)
  })
})

describe('a walk with the top screen alone', () => {
  it('starts with the client idle too', async () => {
    const page = await walkPage({ elsewhere: true, teams: WAIT_TEAMS })
    page.end()
    page.end()
    page.stood()
    page.turn('move 1')
    page.end()
    page.end()
    await page.begin()
    expect(page.story()).toEqual(['cover', posed(ONE)])
  })
})

// The player's chosen scenery in live play (#273): the entry starts on it, and a change in a
// running battle goes in when the client is idle or the game's menu is open. While a turn plays it
// waits for the run's end, and it never costs a pick.
import { describe, expect, it, vi } from 'vitest'

import type { BackgroundName } from '../../gen5/background'
import { setOf } from '../../gen5/backend/live-testing'
import type { entryRun } from '../../gen5/replay-run'
import type { scenerySteps } from '../../gen5/scenery'
import {
  ADDRESSES,
  AT_MENU,
  atMenu,
  BEACH,
  CHANGE,
  changedTo,
  entered,
  FIGHT,
  idle,
  inEntry,
  NUMBERS,
  ROOM_ID,
  WINTER,
} from './live-scenery-testing'
import { enteringPage, livePage, memoryStore, planNames as names } from './live-testing'
import { sceneryOption } from './scenery-option'

vi.mock('../../gen5/replay-run', async (original) => {
  const run = await original<{ entryRun: typeof entryRun }>()
  return { ...run, entryRun: vi.fn(run.entryRun) }
})
vi.mock('../../gen5/scenery', async (original) => {
  const scenery = await original<{ scenerySteps: typeof scenerySteps }>()
  return { ...scenery, scenerySteps: vi.fn(scenery.scenerySteps) }
})

describe('a scenery chosen before the battle', () => {
  it('goes into the entry', async () => {
    const page = await inEntry({ chosen: WINTER })
    expect(entered()).toBe(WINTER)
    page.end()
    page.atPick()
    expect(page.plans).toHaveLength(2)
    expect(page.live.progress().scenery).toBe(WINTER)
  })

  it('is the battle’s own where the player chose none', async () => {
    const page = await inEntry()
    expect(entered()).toBe(page.live.progress().scenery)
    expect(entered()).not.toBe(WINTER)
  })

  // Scene: the player picks while the entry runs under the cover.
  it('picked during the entry changes once the menu stands', async () => {
    const page = await inEntry()
    page.choose(BEACH)
    expect(page.plans).toHaveLength(1)
    page.end()
    page.atPick()
    expect(names(page.plans.at(-1))).toEqual(AT_MENU)
    expect(changedTo()).toBe(BEACH)
  })
})

describe('a change at the game’s open menu', () => {
  it('runs, then waits for the pick of the same request', async () => {
    const page = await atMenu()
    const { rqid } = page.live.progress()
    page.choose(BEACH)
    expect(names(page.plans.at(-1))).toEqual(AT_MENU)
    expect(changedTo()).toBe(BEACH)
    expect(page.live.progress()).toMatchObject({ phase: 'playing', menu: 'turn', changing: true })
    page.atPick()
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'turn', rqid })
    expect(page.live.progress().changing).toBeUndefined()
    page.pick(FIGHT)
    expect(page.live.choices()).toEqual([{ press: 1, choice: `move 1|${String(rqid)}` }])
  })

  it('goes on to the last choice made while it ran', async () => {
    const page = await atMenu()
    page.choose(BEACH)
    const queued = page.plans.length
    page.choose(WINTER)
    expect(page.plans).toHaveLength(queued)
    page.atPick()
    expect(changedTo()).toBe(WINTER)
    expect(names(page.plans.at(-1))).toEqual(AT_MENU)
  })

  // Scene: the Showdown tab answered while the scene was still fading.
  it('closes the menu after it where Showdown answered meanwhile', async () => {
    const page = await atMenu()
    page.choose(BEACH)
    const queued = page.plans.length
    page.turn('move 2')
    expect(page.plans).toHaveLength(queued)
    // The pick is made, so the menu that the change holds asks for nothing.
    expect(page.live.progress().menu).toBeUndefined()
    page.atPick()
    expect(names(page.plans.at(-1))).toContain('write close')
    expect(page.live.choices()).toEqual([])
  })

  it('stops the play by name where it does not finish', async () => {
    const page = await atMenu()
    page.choose(BEACH)
    page.end('failed')
    expect(page.live.progress().phase).toBe('stopped')
    expect(page.live.progress().changing).toBeUndefined()
    expect(page.live.progress().menu).toBeUndefined()
  })
})

describe('a change with the game’s menus closed', () => {
  it('runs with the idle client, and the next round follows it', async () => {
    const page = await idle()
    page.choose(BEACH)
    expect(names(page.plans.at(-1))).toEqual(CHANGE)
    page.turn('move 1')
    expect(names(page.plans.at(-1))).toEqual(CHANGE)
    page.end()
    expect(names(page.plans.at(-1))).toContain('write menu-turn')
    expect(page.live.choices()).toHaveLength(1)
  })

  it('runs after the close of the first menu, with the top screen alone', async () => {
    const page = await inEntry({ elsewhere: true })
    page.choose(BEACH)
    page.end()
    expect(names(page.plans.at(-1))).toContain('write close')
    page.end()
    expect(names(page.plans.at(-1))).toEqual(CHANGE)
  })
})

describe('a choice while a turn plays', () => {
  it('waits for the run’s end, and the last one counts', async () => {
    const page = await atMenu()
    page.turn('move 2')
    const queued = page.plans.length
    page.choose(BEACH)
    page.choose(WINTER)
    expect(page.plans).toHaveLength(queued)
    // The menu closes first, so no turn plays yet and the change goes in behind the close.
    expect(page.own.takes()).toBe('now')
    page.end()
    expect(names(page.plans.at(-1))).toEqual(CHANGE)
    expect(changedTo()).toBe(WINTER)
    page.end()
    expect(names(page.plans.at(-1))).toContain('write menu-turn')
    expect(page.own.takes()).toBe('after-turn')
  })
})

describe('the battle’s own scenery', () => {
  it('comes back, and a choice that stands already queues nothing', async () => {
    const page = await idle()
    const first = entered() ?? ''
    page.choose(BEACH)
    page.end()
    const queued = page.plans.length
    page.choose(BEACH)
    expect(page.plans).toHaveLength(queued)
    page.choose(undefined)
    expect(changedTo()).toBe(first)
    page.end()
    expect(page.live.progress().scenery).toBe(first)
    const after = page.plans.length
    page.choose(undefined)
    expect(page.plans).toHaveLength(after)
  })

  it('queues nothing when picked by name where it stands', async () => {
    const page = await idle()
    const queued = page.plans.length
    page.choose(entered() as BackgroundName)
    expect(page.plans).toHaveLength(queued)
  })
})

describe('a battle that is over', () => {
  it('keeps a choice made after its end for the next one', async () => {
    const page = await idle()
    page.game.battle.lose('p2')
    page.game.battle.sendUpdates()
    page.feed()
    for (let run = 0; run < 3; run += 1) page.end()
    expect(page.live.progress().phase).toBe('ended')
    const queued = page.plans.length
    page.choose(BEACH)
    expect(page.plans).toHaveLength(queued)
    expect(page.option.read()).toBe(BEACH)
    expect(page.own.choice()).toBe(BEACH)
    expect(page.own.takes()).toBe('next-battle')
  })

  it('keeps one made after a stop', async () => {
    const page = await idle()
    page.live.unread()
    const queued = page.plans.length
    page.choose(BEACH)
    expect(page.plans).toHaveLength(queued)
    expect(page.option.read()).toBe(BEACH)
    expect(page.own.takes()).toBe('next-battle')
  })
})

describe('when a choice counts', () => {
  // Scene: the panel is open before the player picked the game file.
  it('is with the battle’s start before the entry begins', () => {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES)
    expect(page.live.scenery.takes()).toBe('at-start')
  })

  it('is said for each place of the battle', async () => {
    const page = await inEntry()
    // Black 2 is starting: the entry has read the choice, which comes under the first menu.
    expect(page.own.takes()).toBe('once-started')
    // The hold of the first menu, before it waits for the pick: no turn plays.
    page.end()
    expect(page.own.takes()).toBe('now')
    page.atPick()
    expect(page.own.takes()).toBe('now')
    page.choose(BEACH)
    expect(page.own.takes()).toBe('now')
    page.atPick()
    page.pick(FIGHT)
    expect(page.own.takes()).toBe('now')
  })
})

// Scene: the player picks with the top screen alone, and the first menu closes by itself.
describe('the close of the first menu', () => {
  it('takes a choice at once, since no turn plays', async () => {
    const page = await inEntry({ elsewhere: true })
    page.end()
    expect(names(page.plans.at(-1))).toContain('write close')
    expect(page.own.takes()).toBe('now')
    expect(page.live.progress().menu).toBeUndefined()
  })
})

/** The fixtures' switch action: its kind 5 sits ten bits up, over the slot that comes in. */
const SWITCH = 5 * 2 ** 10 + 1

// Scene: the game holds the party list's own memory, and after U-turn the turn is not over.
describe('a choice at a party list', () => {
  const own = (species: string, ...moves: string[]) =>
    setOf(species, moves, { ability: 'Pressure' })

  async function atList(move: string) {
    const teams = {
      p1: [own('Dragonite', move), own('Togekiss', 'Splash'), own('Skarmory', 'Roost')],
      p2: [own('Gengar', 'Splash'), own('Blissey', 'Splash')],
    }
    const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { teams })
    page.end()
    page.atPick()
    page.turn('move 1')
    page.end()
    page.end()
    page.atPick()
    return page
  }

  it.each([
    ['after a faint', 'Explosion', 'fainted'],
    ['after U-turn, in the middle of the turn', 'U-turn', 'midTurn'],
  ])('waits for the pick %s', async (_, move, menu) => {
    const page = await atList(move)
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu })
    const queued = page.plans.length
    page.live.scenery.choose(BEACH)
    expect(page.plans).toHaveLength(queued)
    expect(page.live.scenery.takes()).toBe('after-pick')
    page.pick(SWITCH)
    expect(page.live.choices()).toHaveLength(1)
    expect(names(page.plans.at(-1))).toEqual(CHANGE)
    expect(changedTo()).toBe(BEACH)
  })
})

// Scene: the blocks still play, and the menu they lead to is a party list.
describe('a turn that ends at a party list', () => {
  it('says the turn until the list stands', async () => {
    const own = (species: string, ...moves: string[]) =>
      setOf(species, moves, { ability: 'Pressure' })
    const teams = {
      p1: [own('Dragonite', 'Explosion'), own('Togekiss', 'Splash')],
      p2: [own('Gengar', 'Splash'), own('Blissey', 'Splash')],
    }
    const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { teams })
    page.end()
    page.atPick()
    page.turn('move 1')
    page.end()
    expect(page.live.scenery.takes()).toBe('after-turn')
  })
})

// Scene: the player has two battles open on one site, so both pages keep one store.
describe('the choice with a second battle open', () => {
  it('stays with each battle, and the next one starts on the latest', async () => {
    const store = memoryStore()
    const open = async () => {
      const scenery = sceneryOption(store)
      const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { scenery })
      page.end()
      page.atPick()
      return page
    }
    const [first, second] = [await open(), await open()]
    first.live.scenery.choose(BEACH)
    const queued = second.plans.length
    second.atPick()
    second.feed()
    expect(second.plans).toHaveLength(queued)
    expect(second.live.scenery.choice()).toBeUndefined()
    await open()
    expect(entered()).toBe(BEACH)
  })
})

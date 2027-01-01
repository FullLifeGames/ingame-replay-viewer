// A change of the scenery around what else live play does (#273): the catch-up of a battle that the
// page came late to, and the line above the game while the other player picks a Pokémon.
import { describe, expect, it, vi } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import type { entryRun } from '../../gen5/replay-run'
import { scenerySteps } from '../../gen5/scenery'
import { PICK_WAITS } from '../practice/live-said'
import {
  ADDRESSES,
  BEACH,
  CHANGE,
  changedTo,
  entered,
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

describe('a battle that the page came late to', () => {
  const bulky = (species: string, ...moves: string[]) =>
    setOf(species, moves, { ability: 'Pressure' })
  const TEAMS = {
    p1: [bulky('Dragonite', 'Splash'), bulky('Togekiss', 'Splash')],
    p2: [bulky('Snorlax', 'Splash'), bulky('Blissey', 'Splash')],
  }

  // Scene: the Showdown tab reloads at turn 3, and the player picks again under the cover.
  it('starts on the choice and takes a later one once it stands at the turn', async () => {
    const option = sceneryOption(memoryStore())
    option.set(WINTER)
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES, { teams: TEAMS, scenery: option })
    const { game, live } = page
    for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'team 1')
    for (let turn = 1; turn < 3; turn += 1) {
      game.battle.sendUpdates()
      game.battle.choose('p1', 'move 1')
      game.battle.choose('p2', 'move 1')
    }
    game.battle.sendUpdates()
    await live.load()
    live.rejoin(ROOM_ID, game.live.p1)
    live.picked(() => undefined)
    expect(entered()).toBe(WINTER)
    live.scenery.choose(BEACH)
    expect(live.scenery.takes()).toBe('once-started')
    vi.mocked(scenerySteps).mockClear()
    for (let run = 0; run < 6 && live.progress().going !== undefined; run += 1) {
      expect(scenerySteps).not.toHaveBeenCalled()
      page.end()
    }
    expect(live.progress().going).toBeUndefined()
    expect(changedTo()).toBe(BEACH)
    expect(names(page.plans.at(-1))).toEqual(CHANGE)
  })
})

describe('a change while the other player picks a Pokémon', () => {
  const TEAMS = {
    p1: [setOf('Dragonite', ['Dragon Claw'], { ability: 'Pressure' })],
    p2: [
      setOf('Magikarp', ['Splash'], { ability: 'Pressure', level: 1 }),
      setOf('Snorlax', ['Splash'], { ability: 'Pressure' }),
    ],
  }

  async function waiting() {
    const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { teams: TEAMS })
    page.end()
    page.atPick()
    page.turn('move 1')
    page.end()
    page.end()
    expect(page.line()).toBe(PICK_WAITS)
    return page
  }

  it('keeps the line above the game', async () => {
    const page = await waiting()
    page.live.scenery.choose(BEACH)
    expect(names(page.plans.at(-1))).toEqual(CHANGE)
    expect(page.line()).toBe(PICK_WAITS)
    expect(page.live.progress().waits).toBe(true)
    page.end()
    expect(page.line()).toBe(PICK_WAITS)
  })

  it('takes the line off with the next message, and plays it after the change', async () => {
    const page = await waiting()
    page.live.scenery.choose(BEACH)
    page.game.battle.choose('p2', 'switch 2')
    page.game.battle.sendUpdates()
    page.feed()
    expect(page.line()).toBe('')
    page.end()
    expect(names(page.plans.at(-1))).toContain('write menu-turn')
  })

  // Scene: the player picks a scenery while the knock-out still plays.
  it('says nothing of the wait while blocks still wait for the change', async () => {
    const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { teams: TEAMS })
    page.end()
    page.atPick()
    page.turn('move 1')
    page.live.scenery.choose(BEACH)
    page.end()
    expect(names(page.plans.at(-1))).toEqual(CHANGE)
    expect(page.line()).toBe('')
    page.end()
    expect(page.line()).toBe('')
    page.end()
    expect(page.line()).toBe(PICK_WAITS)
  })
})

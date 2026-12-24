// The Choice lock as the Gen 5 page queues it (#241): a block of its own before the PP of a turn's
// menu, and none for the menu that a refused pick opens again.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { gen5Move } from '../../gen5/backend/names'
import { enteringPage, liveNumbers, planNames as names } from './live-testing'

// Invented numbers: sAdapters and the adapter's address in it, and the client's actions. None
// comes from the game.
const ADAPTERS = 0x0213a5c0
const ADDRESSES = { adapters: ADAPTERS, adapter: 0x02180000, actions: 0x02190000 }
const NUMBERS = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
/** The fixtures' action words: a move's kind, ten bits up. */
const FIGHT = 11 * 2 ** 10

const TEAMS = {
  p1: [setOf('Mew', ['Psychic', 'Surf'], { ability: 'Pressure', item: 'Choice Scarf' })],
  p2: [setOf('Snorlax', ['Splash'], { ability: 'Pressure' })],
}

describe('livePlayer with a Scarfed Mew', () => {
  // Scene: Mew used Psychic, and picks Surf at the next menu, which the game's model would bar.
  it('queues the lock before the PP, once', async () => {
    const page = await enteringPage(NUMBERS, 'battle-gen5customgame-1', ADDRESSES, {
      teams: TEAMS,
    })
    const { plans, turn, pick, end, atPick } = page
    end()
    atPick()
    pick(FIGHT + gen5Move('Psychic'))
    turn('move 1')
    end()
    const next = names(plans.at(-1))
    const at = next.indexOf('write locks')
    expect(at).toBeGreaterThan(-1)
    expect(next.indexOf('write pp1')).toBeGreaterThan(at)
    atPick()
    pick(FIGHT + gen5Move('Surf'))
    const again = names(plans.at(-1))
    expect(again).toContain('write menu-turn')
    expect(again.filter((name) => name.includes('locks'))).toEqual([])
  })
})

// Live play when the battle on Showdown moves on while Black 2 plays a run: the entry, or a round's
// blocks before its menu.
import { describe, expect, it } from 'vitest'

import { gen5Move } from '../../gen5/backend/names'
import { enteringPage, liveNumbers, planNames as names } from './live-testing'
import { LIVE_ENDED } from './live-words'

// Invented numbers: sAdapters and the adapter's address in it, and the client's actions. None
// comes from the game.
const ADAPTERS = 0x0213a5c0
const ADDRESSES = { adapters: ADAPTERS, adapter: 0x02180000, actions: 0x02190000 }
const NUMBERS = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
const ROOM_ID = 'battle-gen5customgame-1'
/** The fixtures' move action: its kind 11 sits ten bits up. */
const FIGHT = 11 * 2 ** 10

/** The page during the entry: the dump picked and the battle ready. */
const inEntry = () => enteringPage(NUMBERS, ROOM_ID, ADDRESSES)

describe('livePlayer during the entry', () => {
  // Scene: the Showdown tab answers turn 1 while Black 2 boots; the game's first menu is turn 1's,
  // and a pick there must not go out as the answer to turn 2.
  it('closes the first menu when the Showdown tab answers turn 1 during the entry', async () => {
    const { live, plans, end, atPick, turn, game, pick } = await inEntry()
    turn('move 2')
    end()
    const held = names(plans.at(-1)).filter((name) => /^(write|until)/.test(name))
    expect(held).toEqual(['write hold', 'until closed'])
    end()
    expect(names(plans.at(-1))).toContain('write menu-turn')
    atPick()
    const rqid = game.live.p1.request?.rqid
    expect(live.progress()).toMatchObject({ phase: 'menu', rqid })
    pick(FIGHT + gen5Move('Hydro Pump'))
    expect(live.choices()).toEqual([{ press: 1, choice: `move 1|${String(rqid)}` }])
  })

  // Scene: the foe forfeits while Black 2 boots; the game plays the end and the page says it.
  it('plays the end when the battle ends during the entry', async () => {
    const { live, plans, end, game, feed, said } = await inEntry()
    game.battle.lose('p2')
    game.battle.sendUpdates()
    feed()
    end()
    expect(names(plans.at(-1))).toContain('until closed')
    end()
    end()
    expect(live.progress().phase).toBe('ended')
    expect(said.at(-1)).toBe(LIVE_ENDED)
    expect(live.choices()).toEqual([])
  })
})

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

/** The page after the Showdown tab answered turn 1 at the game's first menu: the game closed that
 * menu, and the round with turn 1's blocks and turn 2's menu is queued. */
async function afterTabAnswer() {
  const page = await inEntry()
  page.end()
  page.atPick()
  page.turn('move 2')
  page.end()
  return page
}

describe('livePlayer during the entry', () => {
  // Scene: the Showdown tab answers turn 1 and the turn plays while Black 2 boots; the game's first
  // menu is turn 1's, and a pick there must not go out as the answer to turn 2.
  it('closes the first menu when turn 1 plays during the entry', async () => {
    const { live, plans, end, atPick, turn, game, pick } = await inEntry()
    turn('move 2')
    end()
    const held = names(plans.at(-1)).filter((name) => /^(write|until)/.test(name))
    expect(held).toEqual(['write hold', 'write close', 'until closed', 'write reopen'])
    end()
    const writes = names(plans.at(-1)).filter((name) => name.startsWith('write'))
    expect([writes[0], writes.at(-1)]).toEqual(['write b1', 'write menu-turn'])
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

describe('livePlayer while a round plays', () => {
  // Scene: the Showdown tab answers turn 2 while the game still plays turn 1's blocks; turn 2's
  // menu opens on a battle that moved on, and a pick there would go out late. Starmie faints on
  // turn 2, so the next menu is the switch after a faint.
  it('closes a menu whose turn the Showdown tab answered while the blocks played', async () => {
    const { live, plans, end, atPick, turn, game } = await afterTabAnswer()
    turn('move 1')
    atPick()
    expect(names(plans.at(-1))).toContain('until closed')
    end()
    expect(names(plans.at(-1))).toContain('write menu-fainted')
    atPick()
    const rqid = game.live.p1.request?.rqid
    expect(live.progress()).toMatchObject({ phase: 'menu', rqid })
    expect(live.choices()).toEqual([])
  })

  // Scene: the foe forfeits while the game still plays turn 1's blocks; the game plays the end
  // and the page says it, with no pick.
  it('plays the end when the battle ends while the blocks played', async () => {
    const { live, plans, end, atPick, game, feed, said } = await afterTabAnswer()
    game.battle.lose('p2')
    game.battle.sendUpdates()
    feed()
    atPick()
    expect(names(plans.at(-1))).toContain('until closed')
    end()
    end()
    expect(live.progress().phase).toBe('ended')
    expect(said.at(-1)).toBe(LIVE_ENDED)
    expect(live.choices()).toEqual([])
  })
})

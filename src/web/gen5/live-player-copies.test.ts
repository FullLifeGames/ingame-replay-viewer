// What the Gen 5 page writes into Black 2 for a Pokémon that copied moves (#241): at the battle's
// first menu, which opens before the page holds the server, and before each later turn's menu.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { gen5Move } from '../../gen5/backend/names'
import type { RunPlan } from '../../gen5/hook'
import { battleWords, monAddressOf, monPointerOf } from './live-battle-testing'
import { enteringPage, liveNumbers, planNames as names } from './live-testing'

// Invented numbers: sAdapters and the adapter's address in it, and the client's actions. None
// comes from the game.
const ADAPTERS = 0x0213a5c0
const ADDRESSES = { adapters: ADAPTERS, adapter: 0x02180000, actions: 0x02190000 }
const NUMBERS = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
const ROOM_ID = 'battle-gen5customgame-1'
/** The fixtures' action words: a move's kind and an item's, ten bits up. */
const FIGHT = 11 * 2 ** 10
const ITEM = 9 * 2 ** 10

const DITTO = setOf('Ditto', ['Transform'], { ability: 'Imposter' })
const STARMIE = setOf('Starmie', ['Recover', 'Surf', 'Splash', 'Psychic'], { ability: 'Pressure' })
const SNORLAX = setOf('Snorlax', ['Splash'], { ability: 'Pressure' })
const TEAMS = { p1: [DITTO, SNORLAX], p2: [STARMIE, SNORLAX] }

/** The player's first mon ID in the fixtures. */
const FIRST = NUMBERS.battle.monIds.firstByClient[NUMBERS.battle.single.clients.player] ?? NaN

/** The page during the entry, and at the battle's first menu. */
const inEntry = (teams = TEAMS) => enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { teams })
async function atFirstMenu(teams = TEAMS) {
  const page = await inEntry(teams)
  page.end()
  page.atPick()
  return page
}

/** The addresses that the step `moves` of `plan` writes, or none without it. */
const written = (plan: RunPlan | undefined): number[] =>
  plan?.steps.flatMap((step) =>
    step.kind === 'write' && step.name === 'moves'
      ? step.writes.flatMap((write) => ('address' in write ? [write.address] : []))
      : [],
  ) ?? []

/** Whether every address lies in the player's Pokémon of start slot `slot`. */
const areIn = (addresses: readonly number[], slot: number) =>
  addresses.every((address) => {
    const at = address - monAddressOf(FIRST + slot)
    return at >= 0 && at < NUMBERS.battle.mon.size
  })

describe('livePlayer with a leading Ditto', () => {
  // Scene: Ditto copied Starmie before the game's own first menu opens. FIGHT reads the moves as
  // the player presses it, so they go in right after the hold.
  it('writes the copy after the hold, before it waits for the pick', async () => {
    const { plans, live, pick } = await atFirstMenu()
    expect(names(plans[1]).slice(0, 3)).toEqual(['write hold', 'write moves', 'until pick'])
    expect(written(plans[1])).toHaveLength(4 * 4 + 1)
    expect(areIn(written(plans[1]), 0)).toBe(true)
    pick(FIGHT + gen5Move('Surf'))
    expect(live.choices().at(-1)?.choice).toMatch(/^move 2\|/)
  })

  // Scene: the Showdown tab answered turn 1 while Black 2 booted; the keys that close the first
  // menu press a copied move.
  it('writes it before the keys that close the first menu', async () => {
    const { plans, turn, end } = await inEntry()
    turn('move 3', 'move 3')
    end()
    const steps = names(plans[1])
    expect(steps.slice(0, 2)).toEqual(['write hold', 'write moves'])
    expect(steps).toContain('until closed')
  })

  // Scene: the turn played, and the next menu opens for Ditto.
  it('writes it again before the next menu, and nothing for the bag it refuses', async () => {
    const { plans, turn, pick, end, atPick } = await atFirstMenu()
    pick(FIGHT + gen5Move('Splash'))
    turn('move 3', 'move 3')
    end()
    const next = names(plans.at(-1))
    expect(next.slice(-4)).toEqual(['write moves', 'write menu-turn', 'until pick', 'mark picked'])
    atPick()
    pick(ITEM)
    const again = names(plans.at(-1))
    expect(again).toContain('write menu-turn')
    expect(again).not.toContain('write moves')
  })

  // Scene: Ditto leaves for Snorlax, which knows its own move.
  it('writes nothing for the Pokémon that comes in', async () => {
    const { plans, turn, pick, end } = await atFirstMenu()
    pick(1 + 5 * 2 ** 10)
    turn('switch 2', 'move 3')
    end()
    expect(names(plans.at(-1))).toContain('write menu-turn')
    expect(written(plans.at(-1))).toEqual([])
  })
})

describe('livePlayer where the memory is not the one it knows', () => {
  // Scene: another Pokémon, or none, stands where the battle keeps Ditto.
  it.each([
    ['another Pokémon', monAddressOf(FIRST + 1)],
    ['no Pokémon', 0],
  ])('stops by name where %s stands in Ditto’s place', async (_, address) => {
    const { plans, ram, end, live } = await inEntry()
    ram.set(monPointerOf(NUMBERS.battle, FIRST), address)
    end()
    expect(plans).toHaveLength(1)
    const { phase, stopped } = live.progress()
    expect(phase).toBe('stopped')
    expect(stopped).toMatch(/memory does not hold your Ditto/)
    expect(stopped?.replaceAll('Black 2', '')).not.toMatch(/\d/)
  })

  // Scene: main RAM holds no server that waits for the actions.
  it('stops where it finds no battle', async () => {
    const { ram, end, live } = await inEntry()
    for (const [address] of battleWords(NUMBERS)) ram.delete(address)
    end()
    expect(live.progress().stopped).toMatch(/server waiting for the actions/)
  })

  // Scene: with no copied move too, the page finds the client at the first menu, whose actions it
  // closes that menu at (#262).
  it('stops where it finds no battle for the first menu of a battle with no copy', async () => {
    const page = await inEntry({ p1: [SNORLAX, DITTO], p2: TEAMS.p2 })
    for (const [address] of battleWords(NUMBERS)) page.ram.delete(address)
    page.end()
    expect(page.plans).toHaveLength(1)
    expect(page.live.progress().stopped).toMatch(/server waiting for the actions/)
  })
})

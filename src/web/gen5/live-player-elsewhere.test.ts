// Live play while the player picks on Showdown's own buttons (#257): what of Showdown reaches the
// game's text box, and the battle's first menu, which the game closes before the player picked.
import { describe, expect, it, vi } from 'vitest'

import { gen5Move } from '../../gen5/backend/names'
import { roundRun } from '../../gen5/live-plan'
import { enteringPage, liveNumbers, planNames as names } from './live-testing'

vi.mock('../../gen5/live-plan', async (original) => {
  const plan = await original<{ roundRun: typeof roundRun }>()
  return { ...plan, roundRun: vi.fn(plan.roundRun) }
})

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
const REFUSAL = "|error|[Unavailable choice] Can't switch: The active Pokémon is trapped"

const inEntry = (elsewhere = false) =>
  enteringPage(NUMBERS, ROOM_ID, ADDRESSES, { picksElsewhere: () => elsewhere })

const printed = () => vi.mocked(roundRun).mock.lastCall?.[2].print

describe('a refusal of a pick made among Showdown’s own buttons', () => {
  // Scene: the player tries a switch that Shadow Tag holds; Showdown says so itself and asks again.
  it('prints nothing in the game, neither then nor with the next turn', async () => {
    const page = await inEntry()
    page.end()
    page.atPick()
    const queued = page.plans.length
    page.live.receive(ROOM_ID, REFUSAL)
    expect(page.plans).toHaveLength(queued)
    page.turn('move 2')
    page.end()
    expect(printed()).toBeUndefined()
  })

  // Scene: the game picked turn 1 itself, and at turn 2 the player tries it on Showdown.
  it('prints nothing for a later request either', async () => {
    const page = await inEntry()
    page.end()
    page.atPick()
    page.pick(FIGHT + gen5Move('Hydro Pump'))
    page.turn('move 1')
    page.end()
    page.atPick()
    page.live.receive(ROOM_ID, REFUSAL)
    page.turn('move 1')
    page.end()
    expect(printed()).toBeUndefined()
  })
})

describe('the first menu while the player picks on Showdown', () => {
  it('closes by keys as the entry ends, and opens again for the same request', async () => {
    const page = await inEntry(true)
    page.end()
    const held = page.plans.at(-1)
    expect(names(held)).toContain('until closed')
    expect(names(held)).not.toContain('until pick')
    expect(held?.steps.some(({ kind }) => kind === 'press')).toBe(true)
    expect(page.live.progress()).toMatchObject({ phase: 'playing', pressing: true })
    page.pick(FIGHT + gen5Move('Hydro Pump'))
    expect(names(page.plans.at(-1))).toContain('write menu-turn')
    page.atPick()
    expect(page.live.progress()).toMatchObject({ phase: 'menu' })
    expect(page.live.progress().pressing).toBeUndefined()
    expect(page.live.choices()).toEqual([])
    page.turn('move 2')
    expect(names(page.plans.at(-1))).toContain('write close')
    // That close goes without a key, so the player's own presses may reach the game.
    expect(page.live.progress().pressing).toBeUndefined()
  })

  it('waits for the pick as before where the player picks in the game', async () => {
    const page = await inEntry()
    page.end()
    expect(names(page.plans.at(-1))).toContain('until pick')
    expect(page.live.progress().pressing).toBeUndefined()
  })
})

// Live play of a double on the Gen 5 page (#199): both Pokémon's picks in one menu, the places a
// party list fills, and the close of the first menu.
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
const ROOM_ID = 'battle-gen5doublescustomgame-1'

/** The fixtures' battle positions: the foe's two, then the player's two, and none. */
const [FAR_0, , FAR_1, NEAR_1, NOBODY] = [1, 2, 3, 4, 9]
/** The fixtures' action words: the kind ten bits up, a target or a place fifteen. */
const fight = (move: string, target = NOBODY) => gen5Move(move) + 11 * 2 ** 10 + target * 2 ** 15
const change = (slot: number, place: number) => slot + 5 * 2 ** 10 + place * 2 ** 15
const NOTHING = 6 * 2 ** 10

const bulky = (species: string, ...moves: string[]) =>
  setOf(species, moves, { ability: 'Pressure' })
const TEAMS = {
  p1: [
    bulky('Dragonite', 'Dragon Claw', 'Memento', 'Hyper Beam'),
    bulky('Togekiss', 'Air Slash', 'Memento', 'Helping Hand'),
    bulky('Skarmory', 'Roost'),
    bulky('Gyarados', 'Earthquake'),
  ],
  p2: ['Steelix', 'Blissey', 'Snorlax'].map((species) => bulky(species, 'Splash')),
}

/** The page at the battle's first menu. `turn` plays a turn on Showdown, both foes at Splash. */
async function atFirstMenu(teams = TEAMS) {
  const more = { teams, format: 'gen5doublescustomgame' }
  const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, more)
  page.end()
  page.atPick()
  const turn = (p1: string) => {
    page.turn(p1, 'default')
  }
  return { ...page, turn }
}

/** The bytes a run's step `name` writes first. */
const written = (
  plan: Awaited<ReturnType<typeof atFirstMenu>>['plans'][number] | undefined,
  name: string,
) =>
  plan?.steps.flatMap((step) =>
    step.kind === 'write' && step.name === name
      ? step.writes.flatMap((write) =>
          'bytes' in write ? [Array.from(write.bytes).slice(0, 2)] : [],
        )
      : [],
  )

describe('livePlayer in a double', () => {
  it('opens the menu of the first turn', async () => {
    const { live, plans } = await atFirstMenu()
    expect(names(plans[1]).slice(0, 2)).toEqual(['write hold', 'until pick'])
    expect(live.progress()).toMatchObject({ phase: 'menu', menu: 'turn' })
  })

  // Scene: Dragonite aims Dragon Claw at the foe's second Pokémon, and Togekiss goes back for
  // Gyarados.
  it('hands out both picks in one choice', async () => {
    const { live, game, pick } = await atFirstMenu()
    pick(fight('Dragon Claw', FAR_1), change(3, 1))
    const rqid = String(game.live.p1.request?.rqid)
    expect(live.choices()).toEqual([{ press: 1, choice: `move 1 2, switch 4|${rqid}` }])
    expect(game.battle.choose('p1', 'move 1 2, switch 4')).toBe(true)
  })

  // Scene: Dragonite aims at Togekiss, and Togekiss uses Helping Hand on Dragonite.
  it('keeps a target on the player’s own side', async () => {
    const { live, pick } = await atFirstMenu()
    pick(fight('Dragon Claw', NEAR_1), fight('Helping Hand', 2))
    expect(live.choices().at(-1)?.choice).toMatch(/^move 1 -2, move 3 -1\|/)
  })

  // Scene: the player picks Gyarados for both places.
  it('prints why and opens the menu again for both', async () => {
    const { live, plans, pick } = await atFirstMenu()
    pick(change(3, 0), change(3, 1))
    expect(live.choices()).toEqual([])
    expect(names(plans.at(-1))).toEqual(
      expect.arrayContaining(['write refused1', 'write menu-turn']),
    )
  })

  // Scene: the Showdown tab chose turn 1 while the game's first menu stood open (D6).
  it('closes the first menu by the keys of a double', async () => {
    const { live, plans, turn } = await atFirstMenu()
    turn('move 1 1, move 1 1')
    const presses = plans.at(-1)?.steps.filter(({ kind }) => kind === 'press')
    expect(presses).toHaveLength(8 + 2 * 13)
    expect(live.choices()).toEqual([])
  })

  // Scene: the left Pokémon's first move is Helping Hand, which only its ally can take; the close
  // presses its second move (#199, F1), and the right Pokémon its first.
  const HELPER = {
    ...TEAMS,
    p1: [
      bulky('Togekiss', 'Helping Hand', 'Air Slash'),
      ...TEAMS.p1.slice(0, 1),
      ...TEAMS.p1.slice(2),
    ],
  }
  const keysOf = (plan: { steps: readonly { kind: string }[] } | undefined) =>
    plan?.steps
      .flatMap((step) => ('buttons' in step ? (step.buttons as readonly string[]) : []))
      .join(' ')
  const home = 'X Up Up Left'
  const CHAIN = `${'B '.repeat(8)}X Up A ${home} Right A ${home} A X Up A ${home} A ${home} A`

  it('closes the first menu with a move that the left Pokémon can aim', async () => {
    const { plans, turn } = await atFirstMenu(HELPER)
    turn('move 2 1, move 1 1')
    expect(keysOf(plans.at(-1))).toBe(CHAIN)
  })

  // Scene: the same while Black 2 boots: the Showdown tab answers turn 1 during the entry, and the
  // hold closes the first menu by keys (`held` in the page).
  it('closes the first menu during the entry by the same moves', async () => {
    const more = { teams: HELPER, format: 'gen5doublescustomgame' }
    const { plans, turn, end } = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, more)
    turn('move 2 1, move 1 1', 'default')
    end()
    expect(keysOf(plans.at(-1))).toBe(CHAIN)
  })

  it('sets the PP of both before the next menu', async () => {
    const { plans, turn, pick, end } = await atFirstMenu()
    pick(fight('Dragon Claw', FAR_0), fight('Air Slash', FAR_0))
    turn('move 1 1, move 1 1')
    end()
    const pp = names(plans.at(-1)).filter((name) => /^write pp\d$/.test(name))
    expect(pp).toHaveLength(6)
  })

  // Scene: both use Memento and faint; one reserve is left, and the player sends it to the right.
  it('opens one party list for two places and sends the last reserve where the player says', async () => {
    const short = { ...TEAMS, p1: TEAMS.p1.slice(0, 3) }
    const { live, plans, game, turn, pick, end, atPick } = await atFirstMenu(short)
    pick(fight('Memento', FAR_0), fight('Memento', FAR_1))
    turn('move 2 1, move 2 2')
    end()
    expect(written(plans.at(-1), 'menu-fainted')).toContainEqual([2, 4])
    atPick()
    pick(change(2, 1))
    const rqid = String(game.live.p1.request?.rqid)
    expect(live.choices().at(-1)?.choice).toBe(`pass, switch 3|${rqid}`)
    expect(game.battle.choose('p1', 'pass, switch 3')).toBe(true)
    game.battle.sendUpdates()
    live.receive(ROOM_ID, game.messages.p1.at(-2) ?? '')
    live.receive(ROOM_ID, game.messages.p1.at(-1) ?? '')
    end()
    expect(names(plans.at(-1))).toContain('write menu-turn')
    pick(NOTHING, fight('Roost'))
    expect(live.choices().at(-1)?.choice).toMatch(/^pass, move 1\|/)
  })
})

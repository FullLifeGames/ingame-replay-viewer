// The wait for the other player's next Pokémon in live play (#267): the line above the game comes
// once the game stands still, after a knock-out or the foe's U-turn, Volt Switch or Baton Pass, and
// goes with the next message.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { PICK_WAITS } from '../practice/live-said'
import { enteringPage, liveNumbers, livePage, planNames as names } from './live-testing'
import { CATCHING_UP, LIVE_ENDED } from './live-words'

// Invented numbers: sAdapters and the adapter's address in it, and the client's actions. None
// comes from the game.
const ADAPTERS = 0x0213a5c0
const ADDRESSES = { adapters: ADAPTERS, adapter: 0x02180000, actions: 0x02190000 }
const NUMBERS = liveNumbers({
  sAdapters: { name: 'sAdapters', kind: 'bss', address: ADAPTERS, module: 'ov1' },
  sCommMode: { name: 'sCommMode', kind: 'bss', address: 0x0213a5b8, module: 'ov1' },
})
const ROOM_ID = 'battle-gen5customgame-1'

const near = (moves: string[]) => setOf('Dragonite', moves, { ability: 'Pressure' })
/** A foe at level 1, which any hit knocks out. */
const weak = (species: string, ...moves: string[]) =>
  setOf(species, moves, { ability: 'Pressure', level: 1 })

/** The player hits with move 1, lays Spikes with 2, blows up with 3 and U-turns with 4. */
const SINGLE = {
  p1: [
    near(['Dragon Claw', 'Spikes', 'Explosion', 'U-turn']),
    setOf('Togekiss', ['Air Slash'], { ability: 'Pressure' }),
    setOf('Skarmory', ['Roost'], { ability: 'Pressure' }),
  ],
  p2: [
    weak('Magikarp', 'Splash', 'U-turn', 'Volt Switch', 'Baton Pass'),
    weak('Shedinja', 'Splash'),
    weak('Snorlax', 'Splash'),
    weak('Blissey', 'Splash'),
  ],
}

type Page = Awaited<ReturnType<typeof enteringPage>>

/** The page at the battle's first menu: the entry ended. */
async function atFirstMenu(teams = SINGLE, format?: string) {
  const more = { teams, ...(format !== undefined && { format }) }
  const page = await enteringPage(NUMBERS, ROOM_ID, ADDRESSES, more)
  page.end()
  page.atPick()
  return page
}

/** Both pick on Showdown while the game's menu stands open: the game closes it and plays the turn.
 * Gives the line while the turn plays; the game stands after it. */
function played(page: Page, p1: string, p2 = 'move 1'): string {
  page.turn(p1, p2)
  page.end()
  const playing = page.line()
  page.end()
  return playing
}

/** The foe picks on Showdown, and the game plays what that brings. */
function foePicks(page: Page, choice: string): string {
  page.game.battle.choose('p2', choice)
  page.game.battle.sendUpdates()
  page.feed()
  const playing = page.line()
  page.end()
  return playing
}

const request = (page: Page) => page.game.live.p1.request?.requestType

describe('the wait for the other player’s next Pokémon', () => {
  it('says nothing while the knock-out plays, and the line once the game stands', async () => {
    const page = await atFirstMenu()
    const playing = played(page, 'move 1')
    expect(request(page)).toBe('wait')
    expect(playing).toBe('')
    expect(page.line()).toBe(PICK_WAITS)
    expect(page.live.progress()).toMatchObject({ phase: 'playing', waits: true })
  })

  it('goes with the next message, before its request came', async () => {
    const page = await atFirstMenu()
    played(page, 'move 1')
    const from = page.game.messages.p1.length
    page.game.battle.choose('p2', 'switch 3')
    page.game.battle.sendUpdates()
    const [first = ''] = page.game.messages.p1.slice(from)
    expect(first).toContain('|switch|')
    page.live.receive(ROOM_ID, first)
    expect(page.line()).toBe('')
    expect(page.live.progress().waits).toBeUndefined()
  })

  it.each([
    ['U-turn', 'move 2'],
    ['Volt Switch', 'move 3'],
    ['Baton Pass', 'move 4'],
  ])('says it after the foe’s %s', async (_, move) => {
    const page = await atFirstMenu()
    expect(played(page, 'move 2', move)).toBe('')
    expect(request(page)).toBe('wait')
    expect(page.line()).toBe(PICK_WAITS)
  })

  // Scene: the foe's next Pokémon faints to the Spikes, and the foe picks once more.
  it('comes, goes and comes again for two picks in a row', async () => {
    const page = await atFirstMenu()
    played(page, 'move 2')
    page.atPick()
    played(page, 'move 1')
    expect(page.line()).toBe(PICK_WAITS)
    expect(foePicks(page, 'switch 2')).toBe('')
    expect(page.game.live.p1.log).toContain('|faint|p2a: Shedinja')
    expect(page.line()).toBe(PICK_WAITS)
  })

  // Scene: Explosion takes both, so each player picks.
  it.each([
    ['both fainted', 'move 3'],
    ['the player’s U-turn', 'move 4'],
  ])('never says it where the player has to pick: %s', async (_, move) => {
    const page = await atFirstMenu()
    played(page, move, 'move 1')
    expect(request(page)).toBe('switch')
    expect(page.line()).toBe('')
    page.atPick()
    expect(page.line()).toBe('')
    expect(page.live.progress().waits).toBeUndefined()
  })

  it('never says it at a turn’s menu', async () => {
    const page = await atFirstMenu()
    played(page, 'move 2')
    page.atPick()
    expect(page.live.progress()).toMatchObject({ phase: 'menu', menu: 'turn' })
    expect(page.line()).toBe('')
  })

  it('goes with a forfeit, and the end is said', async () => {
    const page = await atFirstMenu()
    played(page, 'move 1')
    page.game.battle.lose('p2')
    page.game.battle.sendUpdates()
    page.feed()
    expect(page.line()).toBe('')
    page.end()
    expect(page.said.at(-1)).toBe(LIVE_ENDED)
    expect(page.line()).toBe('')
  })

  // Scene: the Showdown tab reloads while the foe still picks.
  it('stays over a rejoin', async () => {
    const page = await atFirstMenu()
    played(page, 'move 1')
    const queued = page.plans.length
    page.live.rejoin(ROOM_ID, page.game.live.p1)
    expect(page.line()).toBe(PICK_WAITS)
    expect(page.plans).toHaveLength(queued)
  })

  it('leaves a stop’s sentence above the game', async () => {
    const page = await atFirstMenu()
    played(page, 'move 1')
    page.live.unread()
    expect(page.line()).toBe(page.live.progress().stopped)
    expect(page.live.progress().waits).toBeUndefined()
  })

  // Scene: the player opens the game while the foe still picks.
  it('says it once a game that came late stands at the turn', async () => {
    const page = livePage(NUMBERS, ROOM_ID, ADDRESSES, { teams: SINGLE })
    const { game, live } = page
    for (const player of ['p1', 'p2'] as const) game.battle.choose(player, 'team 1')
    for (const [p1, p2] of [
      ['move 2', 'move 1'],
      ['move 1', 'move 1'],
    ] as const) {
      game.battle.sendUpdates()
      game.battle.choose('p1', p1)
      game.battle.choose('p2', p2)
    }
    game.battle.sendUpdates()
    await live.load()
    live.rejoin(ROOM_ID, game.live.p1)
    live.picked(() => undefined)
    expect(page.said.at(-1)).toBe(CATCHING_UP)
    for (let runs = 0; runs < 6 && live.progress().waits !== true; runs += 1) {
      expect(page.line()).toBe('')
      page.end()
    }
    expect(live.progress().going).toBeUndefined()
    expect(names(page.plans.at(-1)).length).toBeGreaterThan(0)
    expect(page.line()).toBe(PICK_WAITS)
  })
})

describe('the wait in a double', () => {
  const bulky = (species: string, ...moves: string[]) =>
    setOf(species, moves, { ability: 'Pressure' })
  const DOUBLE = {
    p1: [
      bulky('Dragonite', 'Dragon Claw', 'Rock Slide', 'Splash'),
      bulky('Togekiss', 'Splash', 'Air Slash'),
    ],
    p2: [
      weak('Magikarp', 'Splash'),
      weak('Snorlax', 'Splash'),
      weak('Blissey', 'Splash'),
      weak('Lapras', 'Splash'),
    ],
  }
  const open = () => atFirstMenu(DOUBLE, 'gen5doublescustomgame')

  it('says it when the foe loses one Pokémon', async () => {
    const page = await open()
    expect(played(page, 'move 1 1, move 1', 'default')).toBe('')
    expect(request(page)).toBe('wait')
    expect(page.line()).toBe(PICK_WAITS)
  })

  // Scene: a trade, so both players pick at once.
  it('never says it when each side loses one Pokémon in the same turn', async () => {
    // Each side's first Pokémon hits the other's second, at level 1.
    const traders = {
      p1: [
        bulky('Dragonite', 'Dragon Claw'),
        weak('Magikarp', 'Splash'),
        bulky('Togekiss', 'Splash'),
      ],
      p2: [bulky('Snorlax', 'Body Slam'), weak('Blissey', 'Splash'), bulky('Lapras', 'Splash')],
    }
    const page = await atFirstMenu(traders, 'gen5doublescustomgame')
    played(page, 'move 1 2, move 1', 'move 1 2, move 1')
    const { log } = page.game.live.p1
    expect(log.match(/\|faint\|p1/g)).toHaveLength(1)
    expect(log.match(/\|faint\|p2/g)).toHaveLength(1)
    expect(request(page)).toBe('switch')
    expect(page.line()).toBe('')
    page.atPick()
    expect(page.live.progress()).toMatchObject({ phase: 'menu' })
    expect(page.live.progress().waits).toBeUndefined()
  })

  it('says it when the foe loses two', async () => {
    const page = await open()
    played(page, 'move 2, move 1', 'default')
    expect(page.game.live.p1.log.match(/\|faint\|p2/g)).toHaveLength(2)
    expect(request(page)).toBe('wait')
    expect(page.line()).toBe(PICK_WAITS)
  })
})

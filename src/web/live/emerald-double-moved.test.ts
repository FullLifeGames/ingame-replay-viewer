// A double whose battle moves on, or is refused, while Emerald asks the second Pokémon (#251). A
// kept pick answers the request it was made for and no other, and goes out once.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen3/live-sim-testing'
import { POSITION } from '../../gen3/stream/format'
import { OWN_LINE, SAID, SENT_LINE } from '../practice/live-said'
import { atDouble, doubleGame, doubleTeams, reopened, ROOM } from './emerald-testing'
import { EMERALD } from './emerald-words'

type Page = ReturnType<typeof atDouble>

const { far, farRight } = POSITION
const SPLASHES = 'move 1, move 1'

/** The page at the right Pokémon's menu, with Mewtwo's Psychic kept. */
function atRight(page = atDouble()) {
  page.picks('move', 0, false, farRight)
  page.opens(2)
  return page
}

/** Both picks made and handed out: Psychic at the far right foe, Tackle at the far left one. */
function answered() {
  const page = atRight()
  page.picks('move', 1, false, far)
  expect(page.chosen).toHaveLength(1)
  return page
}

/** The last part opens the menu of the left Pokémon: the page asks for both picks. */
const expectLeft = ({ game }: Page) => {
  expect(game.parts.at(-1)?.at(-1)).toMatchObject({ op: 'choose', position: 'near', back: false })
}

/** Both Pokémon splash, from menu `menu` on, and their answer alone goes out. */
function splashBoth(page: Page, menu: number) {
  const before = page.chosen.length
  page.opens(menu)
  page.picks('move', 3)
  expect(page.chosen).toHaveLength(before)
  page.opens(menu + 1)
  page.picks('move', 2)
  page.live.tick()
  expect(page.chosen.slice(before).map(({ choice }) => choice)).toEqual([
    `move 4, move 3|${page.rqid()}`,
  ])
}

/** The open request's message with `changes` to its text. */
const requestWith = ({ battle, rqid }: Page, ...changes: readonly [string, string][]) =>
  changes.reduce(
    (text, [from, to]) => {
      expect(text).toContain(from)
      return text.replace(from, to)
    },
    (battle.messages.p1.at(-1) ?? '').replace(`"rqid":${rqid()}`, '"rqid":99'),
  )

describe('a double’s answer that is refused (#251)', () => {
  it('asks for both picks again after Showdown’s refusal', () => {
    const page = answered()
    page.live.receive(ROOM, "|error|[Invalid choice] Can't move: Mewtwo's Psychic is disabled")
    page.live.tick()
    expect(page.game.parts.at(-1)).toEqual(reopened("Can't move: Mewtwo's Psychic is disabled"))
    expectLeft(page)
    splashBoth(page, 3)
  })

  // Scene: the foe's Shadow Tag traps Smeargle, which the request only hints at.
  it('asks for both picks again at the new request after a refused switch', () => {
    const tag = { ...setOf('Gothitelle', ['Splash']), ability: 'Shadow Tag' }
    const page = atRight(atDouble(doubleGame({ p2: doubleTeams().p2.with(0, tag) })))
    page.picks('switch', 2)
    const choice = page.chosen[0]?.choice.split('|')[0] ?? ''
    expect(choice).toBe('move 1 2, switch 3')
    expect(page.battle.offer('p1', choice)).toBe(false)
    page.feed()
    page.live.tick()
    expect(page.game.asked).toEqual(['start', 'append', 'append'])
    expect(page.game.lastOps()).toEqual(['print', 'choose'])
    expectLeft(page)
    splashBoth(page, 3)
  })

  it.each([
    ['lost', SAID.lost],
    ['no-battle', SAID.refusals['no-battle']],
  ])('asks for both picks again when the add-on says %s', (refusal, line) => {
    const page = answered()
    page.live.answered(1, refusal)
    page.live.tick()
    expect(page.game.parts.at(-1)).toEqual(reopened(line))
    expectLeft(page)
    splashBoth(page, 3)
  })

  it('opens nothing after a late answer, and both menus when the request comes again', () => {
    const page = answered()
    page.live.answered(1, 'late')
    page.live.tick()
    expect(page.said.at(-1)).toBe(EMERALD.late)
    expect(page.game.asked).toEqual(['start', 'append'])
    page.live.receive(ROOM, page.battle.messages.p1.at(-1) ?? '')
    expectLeft(page)
    splashBoth(page, 3)
  })
})

describe('a battle that moves on while the right Pokémon is asked (#251)', () => {
  // Scene: the player picks on Showdown, or the clock picks.
  it('closes the menu and never sends the kept pick with the next request', () => {
    const page = atRight()
    page.play('move 4, move 3', SPLASHES)
    expect(page.game.asked).toEqual(['start', 'append', 'close 2', 'append'])
    expectLeft(page)
    page.picks('closed')
    expect(page.chosen).toEqual([])
    splashBoth(page, 3)
  })

  // Scene: the player's key was faster than the close word.
  it('sends nothing for a pick made in the menu that closes', () => {
    const page = atRight()
    page.play('move 4, move 3', SPLASHES)
    page.picks('move', 1, false, far)
    expect(page.chosen).toEqual([])
    splashBoth(page, 3)
  })

  // Scene: the left pick ended its menu, and the turn was over before a frame looked at it.
  it('drops a left pick that comes after its turn', () => {
    const page = atDouble()
    page.game.ends('move', 0, false, farRight)
    page.play('move 4, move 3', SPLASHES)
    page.live.tick()
    expect(page.game.asked).toEqual(['start', 'append'])
    expectLeft(page)
    splashBoth(page, 2)
  })

  // Scene: the foe replaces its fainted Pokémon, so Alice's request closes and none follows yet.
  it('drops the kept pick when the request closes with no other one', () => {
    const p2 = doubleTeams().p2.with(1, setOf('Umbreon', ['Splash'], 1))
    const page = atRight(atDouble(doubleGame({ p2 })))
    page.play('move 3, move 3', SPLASHES)
    expect(page.game.asked).toEqual(['start', 'append', 'close 2', 'append'])
    expect(page.game.lastOps().at(-1)).toBe('partEnd')
    page.battle.offer('p2', 'pass, switch 3')
    page.feed()
    expectLeft(page)
    splashBoth(page, 3)
  })

  // Scene: the other place's Pokémon differs in a new request at the same log.
  it('drops the kept pick when a new request asks something else', () => {
    const page = atRight()
    page.live.receive(ROOM, requestWith(page, ['"pp":16', '"pp":15']))
    expectLeft(page)
    expect(page.game.asked).toEqual(['start', 'append', 'append', 'close 2'])
    expect(page.chosen).toEqual([])
  })

  it('keeps the pick when the server sends the same request under a new ID', () => {
    const page = atRight()
    page.live.receive(ROOM, requestWith(page))
    page.live.tick()
    expect(page.game.asked).toEqual(['start', 'append'])
    page.picks('move', 1, false, far)
    page.live.tick()
    expect(page.chosen).toEqual([{ press: 1, choice: 'move 1 2, move 2 1|99' }])
  })
})

describe('a Showdown tab that comes back while the right Pokémon is asked (#251)', () => {
  it('keeps the pick when the battle is the one it played', () => {
    const page = atRight()
    page.live.rejoin(ROOM, { ...page.battle.live.p1 })
    page.live.tick()
    expect(page.game.asked).toEqual(['start', 'append'])
    page.picks('move', 1, false, far)
    expect(page.chosen).toEqual([{ press: 1, choice: `move 1 2, move 2 1|${page.rqid()}` }])
  })

  it('drops the pick when the battle went on', () => {
    const page = atRight()
    page.battle.choose('move 4, move 3', SPLASHES)
    page.live.rejoin(ROOM, { ...page.battle.live.p1 })
    expectLeft(page)
    splashBoth(page, 3)
  })

  // Scene: the join came alone, and the request follows in a message of its own.
  it('asks for both picks again when the request was gone', () => {
    const page = atRight()
    page.live.rejoin(ROOM, { ...page.battle.live.p1, request: undefined })
    expect(page.game.asked.at(-1)).toBe('close 2')
    page.live.receive(ROOM, page.battle.messages.p1.at(-1) ?? '')
    expectLeft(page)
    splashBoth(page, 3)
  })
})

describe('a pick on Showdown while a double’s menus are open (#251)', () => {
  it('says so over both menus, and the game’s answer for both replaces it', () => {
    const page = atDouble()
    page.live.own(Number(page.rqid()))
    atRight(page)
    expect(page.said.at(-1)).toBe(OWN_LINE)
    page.live.own(undefined)
    expect(page.said.at(-1)).toBe('Pick for Smeargle. Z goes back to Mewtwo.')
    page.live.own(Number(page.rqid()))
    page.picks('move', 1, false, far)
    page.live.answered(1)
    expect(page.said.at(-1)).toBe(SENT_LINE)
    expect(page.chosen).toHaveLength(1)
  })
})

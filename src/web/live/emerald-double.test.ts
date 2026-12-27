// The round of a double on Emerald's live page (#251): the game asks Alice's two Pokémon one after
// the other, and one answer for both goes out. Mewtwo stands left and Smeargle right. A battle of
// @pkmn/sim feeds the page, as the add-on does. Each scene looks at what went out, not only at what
// the page shows.
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen3/live-sim-testing'
import { NO_SLOT } from '../../gen3/stream/choose'
import { POSITION } from '../../gen3/stream/format'
import { SAID } from '../practice/live-said'
import { atDouble, doubleGame, doubleTeams, reopened } from './emerald-testing'
import { BAG_LINE, EMERALD, RUN_LINE } from './emerald-words'

type Page = ReturnType<typeof atDouble>

const { near, far, nearRight, farRight } = POSITION

/** The CHOOSE that the last part ends with. */
function lastMenu({ game }: Page) {
  const menu = game.parts.at(-1)?.at(-1)
  if (menu?.op !== 'choose') throw new Error('the part ends with no CHOOSE')
  return menu
}

/** The page at the right Pokémon's menu, after Mewtwo's Psychic at the far right foe. */
function atRight(page = atDouble()) {
  page.picks('move', 0, false, farRight)
  page.opens(2)
  return page
}

/** The choices that went out, without their request's ID. */
const sent = ({ chosen }: Page) => chosen.map(({ choice }) => choice.split('|')[0])

describe('a turn of a double in Emerald (#251)', () => {
  it('asks one Pokémon after the other and sends one answer for both, once', () => {
    const page = atDouble()
    expect(lastMenu(page)).toMatchObject({ position: 'near', taken: NO_SLOT, back: false })
    page.picks('move', 0, false, farRight)
    expect(page.chosen).toEqual([])
    expect(page.game.asked).toEqual(['start', 'append'])
    expect(page.game.lastOps()).toEqual(['choose'])
    expect(lastMenu(page)).toMatchObject({ position: 'nearRight', back: true })
    page.opens(2)
    page.picks('move', 1, false, near)
    page.live.tick()
    page.live.tick()
    expect(page.chosen).toEqual([{ press: 1, choice: `move 1 2, move 2 -1|${page.rqid()}` }])
    expect(page.game.asked).toEqual(['start', 'append'])
    page.play('move 1 2, move 2 -1', 'move 1, move 1')
    expect(lastMenu(page)).toMatchObject({ position: 'near' })
    expect(page.chosen).toHaveLength(1)
  })

  // Scene: the game names a target for each move, also for one that takes none.
  it('names no target for a move that takes none, and the ally for Helping Hand', () => {
    const page = atDouble()
    page.picks('move', 1, false, far)
    page.opens(2)
    page.picks('move', 2, false, nearRight)
    expect(sent(page)).toEqual(['move 2 -2, move 3'])
  })

  it('takes a switch at the left, and tells the right menu which Pokémon it took', () => {
    const page = atDouble()
    page.picks('switch', 3)
    expect(lastMenu(page)).toMatchObject({ position: 'nearRight', taken: 3 })
    page.opens(2)
    page.picks('switch', 3)
    expect(page.game.parts.at(-1)).toEqual(reopened(SAID.reasons.twice))
    page.opens(3)
    page.picks('switch', 2)
    expect(sent(page)).toEqual(['switch 4, switch 3'])
  })

  it('goes back to the left Pokémon with B and forgets its pick', () => {
    const page = atRight()
    page.picks('back')
    expect(page.chosen).toEqual([])
    expect(page.game.lastOps()).toEqual(['choose'])
    expect(lastMenu(page)).toMatchObject({ position: 'near', back: false })
    page.opens(3)
    page.picks('move', 3)
    page.opens(4)
    page.picks('move', 2)
    expect(sent(page)).toEqual(['move 4, move 3'])
  })

  it('offers no Tera at the right once the left took it, and offers it again after B', () => {
    const page = atDouble()
    const { gimmick, gimmickValue } = lastMenu(page)
    expect(gimmick).toBe('tera')
    page.picks('move', 0, true, far)
    expect(lastMenu(page).gimmick).toBe('none')
    page.opens(2)
    page.picks('back')
    expect(lastMenu(page)).toMatchObject({ position: 'near', gimmick, gimmickValue })
    page.opens(3)
    page.picks('move', 0, false, far)
    expect(lastMenu(page).gimmick).toBe('tera')
    page.opens(4)
    page.picks('move', 1, true, far)
    expect(sent(page)).toEqual(['move 1 1, move 2 1 terastallize'])
  })
})

describe('a pick of the right Pokémon with no answer (#251)', () => {
  // Scenes: the game aims Doodle at the ally, which Showdown does not take, and the two entries of
  // the menu that a Showdown battle has no answer for.
  it.each<[string, Parameters<Page['picks']>, string]>([
    ['Doodle at the ally', ['move', 0, false, near], SAID.reasons.target],
    ['the Bag', ['bag'], BAG_LINE],
    ['Run', ['run'], RUN_LINE],
  ])('opens the right menu alone again after %s', (_, pick, line) => {
    const page = atRight()
    page.picks(...pick)
    expect(page.game.parts.at(-1)).toEqual(reopened(line))
    expect(lastMenu(page)).toMatchObject({ position: 'nearRight', back: true })
    expect(page.chosen).toEqual([])
    page.opens(3)
    page.picks('move', 0, false, far)
    expect(sent(page)).toEqual(['move 1 2, move 1 1'])
  })

  // Scene: Gigaton Hammer cannot be used twice in a row.
  it('says that a move is disabled, whatever the game aimed at', () => {
    const page = atDouble()
    page.play('move 4, move 4 1', 'move 1, move 1')
    page.opens(2)
    page.picks('move', 3)
    page.opens(3)
    page.picks('move', 3, false, near)
    expect(page.game.parts.at(-1)).toEqual(reopened(SAID.reasons.disabled))
    expect(lastMenu(page).position).toBe('nearRight')
    expect(page.chosen).toEqual([])
  })

  // Scene: Smeargle is locked into Outrage, for which the request lists one move and no target.
  it('says that a Pokémon is locked, and sends its move with no target', () => {
    const p1 = doubleTeams().p1.with(1, setOf('Smeargle', ['Outrage', 'Tackle']))
    const page = atDouble(doubleGame({ p1 }))
    page.play('move 4, move 1', 'move 1, move 1')
    page.opens(2)
    page.picks('move', 3)
    page.opens(3)
    page.picks('move', 1, false, far)
    expect(page.game.parts.at(-1)).toEqual(reopened(SAID.reasons.locked))
    page.opens(4)
    page.picks('move', 0, false, far)
    expect(sent(page)).toEqual(['move 4, move 1'])
  })
})

/** Bob's Garchomp in front, whose Earthquake knocks out each Pokémon of level 1. */
const QUAKE = doubleTeams().p2.with(0, setOf('Garchomp', ['Earthquake']))

/** The page after that Earthquake: Alice's Pokémon at `frail` have level 1, and she has `count`. */
function afterQuake(frail: readonly number[], count: number) {
  const p1 = doubleTeams()
    .p1.slice(0, count)
    .map((set, at) => (frail.includes(at) ? { ...set, level: 1 } : set))
  const page = atDouble(doubleGame({ p1, p2: QUAKE }))
  page.play('move 4, move 3', 'move 1, move 1')
  page.opens(2)
  return page
}

describe('a forced switch in a double (#251)', () => {
  it('opens the list for each place after two faints, and B goes back', () => {
    const page = afterQuake([0, 1], 4)
    expect(lastMenu(page)).toMatchObject({ menu: 'switch', position: 'near', back: false })
    expect(page.said.at(-1)).toBe('Pick who comes in for Mewtwo.')
    page.picks('switch', 2)
    expect(lastMenu(page)).toMatchObject({ position: 'nearRight', taken: 2, back: true })
    page.opens(3)
    expect(page.said.at(-1)).toBe('Pick who comes in for Smeargle. Z goes back to the left place.')
    page.picks('back')
    expect(lastMenu(page)).toMatchObject({ position: 'near', taken: NO_SLOT })
    page.opens(4)
    page.picks('switch', 3)
    page.opens(5)
    page.picks('switch', 2)
    expect(sent(page)).toEqual(['switch 4, switch 3'])
    page.play('switch 4, switch 3')
  })

  it('sends the last Pokémon to the left place and passes at the right', () => {
    const page = afterQuake([0, 1], 3)
    expect(lastMenu(page)).toMatchObject({ menu: 'switch', position: 'near', back: true })
    expect(page.said.at(-1)).toBe('Pick who comes in on the left. Z leaves the left place empty.')
    page.picks('switch', 2)
    expect(sent(page)).toEqual(['switch 3, pass'])
    page.play('switch 3, pass')
  })

  it('sends the last Pokémon to the right place once B left the left one empty (#261)', () => {
    const page = afterQuake([0, 1], 3)
    page.picks('back')
    expect(page.chosen).toEqual([])
    expect(page.game.lastOps()).toEqual(['choose'])
    const right = { menu: 'switch', position: 'nearRight', taken: NO_SLOT, back: true }
    expect(lastMenu(page)).toMatchObject(right)
    page.opens(3)
    expect(page.said.at(-1)).toBe('Pick who comes in for Smeargle. Z goes back to the left place.')
    page.picks('back')
    expect(lastMenu(page)).toMatchObject({ position: 'near', back: true })
    page.opens(4)
    page.picks('back')
    page.opens(5)
    page.picks('switch', 2)
    expect(sent(page)).toEqual(['pass, switch 3'])
    page.play('pass, switch 3')
  })

  it('asks the one place that needs a Pokémon', () => {
    const page = afterQuake([1], 4)
    expect(lastMenu(page)).toMatchObject({ menu: 'switch', position: 'nearRight', back: false })
    expect(page.said.at(-1)).toBe('Pick who comes in for Smeargle.')
    page.picks('switch', 3)
    expect(sent(page)).toEqual(['pass, switch 4'])
    page.play('pass, switch 4')
  })
})

describe('a place of a double that is not asked (#251)', () => {
  // Scene: Magikarp faints with nobody behind it. Pawmot acts alone, then revives it.
  it('passes for a fainted Pokémon, and opens the list for a revival', () => {
    const p1 = [
      setOf('Magikarp', ['Splash'], 1),
      { ...setOf('Pawmot', ['Splash', 'Revival Blessing']), ability: 'Levitate' },
    ]
    const page = atDouble(doubleGame({ p1, p2: QUAKE }))
    page.play('move 1, move 1', 'move 1, move 1')
    expect(lastMenu(page)).toMatchObject({ menu: 'turn', position: 'nearRight', back: false })
    page.opens(2)
    expect(page.said.at(-1)).toBe('Pick for Pawmot.')
    page.picks('move', 1)
    expect(sent(page)).toEqual(['pass, move 2'])
    page.play('pass, move 2', 'move 1, move 1')
    expect(lastMenu(page)).toMatchObject({ menu: 'revive', position: 'nearRight' })
    page.opens(3)
    expect(page.said.at(-1)).toBe(EMERALD.revive)
    page.picks('switch', 0)
    expect(sent(page).at(-1)).toBe('pass, switch 1')
    page.play('pass, switch 1')
  })

  // Scene: Tatsugiri commands from inside Dondozo's mouth.
  it.each([
    ['left', ['Tatsugiri', 'Dondozo'], 'nearRight', 'pass, move 1'],
    ['right', ['Dondozo', 'Tatsugiri'], 'near', 'move 1, pass'],
  ] as const)('passes for a commanding Pokémon at the %s', (_, names, position, choice) => {
    const p1 = names.map((name) => ({ ...setOf(name, ['Splash']), ability: 'Commander' }))
    const page = atDouble(doubleGame({ p1 }))
    expect(lastMenu(page)).toMatchObject({ position, back: false })
    page.picks('move', 0)
    expect(sent(page)).toEqual([choice])
    page.play(choice, 'move 1, move 1')
  })
})

describe('the status line of a double (#251)', () => {
  it('names the Pokémon that is asked, and where Z leads', () => {
    const page = atDouble()
    expect(page.said.at(-1)).toBe('Pick for Mewtwo.')
    atRight(page)
    expect(page.said.at(-1)).toBe('Pick for Smeargle. Z goes back to Mewtwo.')
    page.picks('back')
    page.opens(3)
    expect(page.said.at(-1)).toBe('Pick for Mewtwo.')
  })

  // Scene: Smeargle used Hyper Beam last turn.
  it('says the lines of the asked Pokémon, such as its recharge turn', () => {
    const p1 = doubleTeams().p1.with(1, setOf('Smeargle', ['Hyper Beam', 'Splash']))
    const page = atDouble(doubleGame({ p1 }))
    page.play('move 4, move 1 1', 'move 1, move 1')
    page.opens(2)
    page.picks('move', 3)
    expect(page.game.parts.at(-1)).toEqual(
      reopened('Smeargle must recharge. Any move passes this turn.'),
    )
  })
})

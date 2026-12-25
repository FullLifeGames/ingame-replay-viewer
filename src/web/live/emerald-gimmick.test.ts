// The gimmicks on Emerald's live page (#252): the game's menu offers what Showdown's request does,
// and a pick ended after START takes it, in Showdown's word. A battle of @pkmn/sim feeds the page,
// as the add-on does. Each scene looks at what went out and whether the simulator takes it.
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { gameOf, held, requestIn } from '../../gen3/live-gimmick-testing'
import { Gen9Game } from '../../gen3/live-sim-testing'
import { POSITION } from '../../gen3/stream/format'
import type { PlacePick } from '../../live/answer'
import { SAID } from '../practice/live-said'
import { type Ended, menuOf } from './emerald-gimmick-testing'
import { atDouble, atFirstMenu, reopened, ROOM } from './emerald-testing'

type Page = ReturnType<typeof atFirstMenu>

const { near, far, nearRight, farRight } = POSITION

const SNORLAX = held('Snorlax', 'Normalium Z', ['Body Slam', 'Splash'])
const CHARIZARD = held('Charizard', 'Charizardite X', ['Splash', 'Dragon Claw'])
const GARCHOMP = held('Garchomp', 'Groundium Z', ['Earthquake', 'Splash'])
const GMAX = { ...held('Gengar', '', ['Splash', 'Shadow Ball']), gigantamax: true }
const PLAIN = held('Blissey', '', ['Splash', 'Helping Hand', 'Earthquake', 'Soft-Boiled'])
const FOES = ['Chansey', 'Umbreon', 'Clefable', 'Audino'].map((name) => held(name, '', ['Splash']))

/** A battle of `format` with `team` in front of the page's player. */
const battle = (team: PokemonSet[], format: string) => new Gen9Game({ p1: team, p2: FOES }, format)

const single = (lead: PokemonSet) => atFirstMenu(battle([lead, PLAIN, PLAIN], 'gen9nationaldex'))

const double = (left: PokemonSet, right: PokemonSet) =>
  atDouble(battle([left, right, PLAIN, PLAIN], 'gen9nationaldexdoubles'))

/** The CHOOSE that the last part ends with. */
function lastMenu({ game }: Page) {
  const menu = game.parts.at(-1)?.at(-1)
  if (menu?.op !== 'choose') throw new Error('the part ends with no CHOOSE')
  return menu
}

/** The last choice that went out, without its request's ID. */
const sent = ({ chosen }: Page) => chosen.at(-1)?.choice.split('|')[0]

/** Hands the last choice to the simulator, which has to take it. */
function takes(page: Page, foe = 'move 1'): void {
  expect(page.battle.offer('p1', sent(page) ?? '')).toBe(true)
  expect(page.battle.offer('p2', foe)).toBe(true)
  page.feed()
}

describe('a gimmick picked in a single', () => {
  it('goes out behind the move, and the next menu has none', () => {
    const page = single(CHARIZARD)
    expect(lastMenu(page).gimmick).toBe('mega')
    page.picks('move', 0, true)
    expect(sent(page)).toBe('move 1 mega')
    takes(page)
    expect(lastMenu(page)).toMatchObject({ gimmick: 'none' })
    expect(page.said.filter((line) => line.includes("Showdown's own buttons"))).toEqual([])
  })

  it('takes none without START', () => {
    const page = single(CHARIZARD)
    page.picks('move', 0, false)
    expect(sent(page)).toBe('move 1')
  })

  it('takes none where START was pressed and nothing is on offer', () => {
    const page = single(CHARIZARD)
    page.picks('move', 0, true)
    takes(page)
    page.opens(2)
    page.picks('move', 1, true)
    expect(sent(page)).toBe('move 2')
  })

  it('reopens the menu with its offer when an old add-on refuses the word', () => {
    const page = single(CHARIZARD)
    page.picks('move', 0, true)
    page.live.answered(1, 'kind')
    page.live.tick()
    expect(page.game.parts.at(-1)).toEqual(reopened(SAID.refusals.kind))
    expect(SAID.refusals.kind).toContain('Install the add-on again.')
    expect(lastMenu(page).gimmick).toBe('mega')
  })
})

describe('a Z-Move and a Max Move at their targets', () => {
  it('sends Earthquake as a Z-Move to the foe that the game names', () => {
    const page = double(GARCHOMP, CHARIZARD)
    page.picks('move', 0, true, farRight)
    page.opens(2)
    page.picks('move', 0, false, nearRight)
    expect(sent(page)).toBe('move 1 2 zmove, move 1')
    takes(page, 'move 1, move 1')
  })

  // Scene: the game shows the targets of a status Z-Move, and Helping Hand takes the ally alone.
  it('sends Helping Hand as a Z-Move to the ally, whatever the game named', () => {
    const helper = held('Blissey', 'Normalium Z', ['Helping Hand'])
    const page = double(helper, CHARIZARD)
    page.picks('move', 0, true, far)
    page.opens(2)
    page.picks('move', 0, false, near)
    expect(sent(page)).toBe('move 1 -2 zmove, move 1')
    takes(page, 'move 1, move 1')
  })

  it('says that Earthquake as a Z-Move cannot aim at the user', () => {
    const page = double(GARCHOMP, CHARIZARD)
    page.picks('move', 0, true, near)
    expect(page.game.parts.at(-1)).toEqual(reopened(SAID.reasons.target))
  })
})

/** The menu of the open request of a Gen 8 battle of `team`, past `picks`. */
function maxMenu(game: Gen9Game, team: PokemonSet[], picks: readonly PlacePick[] = []) {
  return menuOf(requestIn(game), team, picks)
}

/** The words of the answer that a menu's end gives, without the request's ID. */
const wordsOf = (step: ReturnType<ReturnType<typeof maxMenu>['ends']>) =>
  'choice' in step ? (step.choice.split('|')[0] ?? '') : ''

const move = (slot: number, gimmick: boolean, target: number = near) =>
  ({ end: 'move', slot, gimmick, target }) as const

/** The choice that the two menus of a double's turn give, the left one ended by `left` and the
 * right one with its second move at the user. */
function doubleTurn(left: Ended) {
  const team = [PLAIN, CHARIZARD, PLAIN, PLAIN]
  const game = gameOf(team, 'gen8doublescustomgame', FOES)
  const first = maxMenu(game, team)
  const step = first.ends(left)
  if (!('picks' in step)) throw new Error('the left menu gave no pick')
  const second = maxMenu(game, team, step.picks)
  const choice = wordsOf(second.ends(move(0, false, nearRight)))
  return { gimmick: first.choose.gimmick, choice, taken: game.offer('p1', choice) }
}

describe('a Max Move at its target', () => {
  it('sends Earthquake to the foe that the game names, and Max Guard without one', () => {
    expect(doubleTurn(move(2, true, far))).toEqual({
      gimmick: 'dynamax',
      choice: 'move 3 1 max, move 1',
      taken: true,
    })
    expect(doubleTurn(move(1, true, nearRight)).choice).toBe('move 2 max, move 1')
  })
})

describe('a Dynamaxed Pokémon', () => {
  it('needs no word in its next turn, and its menu keeps the Gigantamax', () => {
    const team = [GMAX, PLAIN]
    const game = gameOf(team, 'gen8customgame', FOES)
    const first = maxMenu(game, team)
    expect(first.choose).toMatchObject({ gimmick: 'dynamax', gigantamax: true })
    expect(wordsOf(first.ends(move(0, true)))).toBe('move 1 max')
    game.choose('move 1 max', 'move 1')
    const next = maxMenu(game, team)
    expect(next.choose).toMatchObject({ gimmick: 'none', gigantamax: true })
    expect(wordsOf(next.ends(move(0, false)))).toBe('move 1')
    game.choose('move 1', 'move 1')
  })
})

describe('the gimmicks of a double’s two places', () => {
  it('offers a Mega Evolution at the right after a Z-Move at the left', () => {
    const page = double(SNORLAX, CHARIZARD)
    expect(lastMenu(page).gimmick).toBe('zMove')
    page.picks('move', 0, true, far)
    expect(lastMenu(page)).toMatchObject({ position: 'nearRight', gimmick: 'mega' })
    page.opens(2)
    page.picks('move', 1, true, farRight)
    expect(sent(page)).toBe('move 1 1 zmove, move 2 2 mega')
    takes(page, 'move 1, move 1')
  })

  it('offers no second Z-Move at the right, and the left’s offer again after B', () => {
    const page = double(SNORLAX, GARCHOMP)
    page.picks('move', 0, true, far)
    expect(lastMenu(page).gimmick).toBe('none')
    page.opens(2)
    expect(page.said.at(-1)).toBe('Pick for Garchomp. Z goes back to Snorlax.')
    page.picks('back')
    expect(lastMenu(page)).toMatchObject({ position: 'near', gimmick: 'zMove' })
    page.opens(3)
    page.picks('move', 1, false)
    expect(lastMenu(page)).toMatchObject({ position: 'nearRight', gimmick: 'zMove' })
  })

  it('offers both again after Showdown refuses the answer', () => {
    const page = double(SNORLAX, CHARIZARD)
    page.picks('move', 0, true, far)
    page.opens(2)
    page.picks('move', 0, true, far)
    page.live.receive(ROOM, "|error|[Invalid choice] Can't move: Snorlax's Body Slam is disabled")
    page.live.tick()
    expect(lastMenu(page)).toMatchObject({ position: 'near', gimmick: 'zMove' })
    page.opens(3)
    page.picks('move', 0, true, far)
    expect(lastMenu(page)).toMatchObject({ position: 'nearRight', gimmick: 'mega' })
  })
})

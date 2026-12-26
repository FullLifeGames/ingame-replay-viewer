// Emerald's live play with a Zoroark of the player's own (#258): the page hands the game the
// DISGUISE, and a pick in the party list names the right Pokémon to Showdown while the disguise
// stands. The simulator takes each answer.
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { emeraldPage } from './emerald-testing'

const MOVES = ['Splash', 'Memento', 'U-turn']
const fox = () => ({ ...setOf('Zoroark', MOVES, 80), ability: 'Illusion' })
const [FOX, BLISSEY, GENGAR, SCIZOR] = [0, 1, 2, 3]
const party = () => [fox(), ...['Blissey', 'Gengar', 'Scizor'].map((name) => setOf(name, MOVES))]
const foes = (): PokemonSet[] => [setOf('Mewtwo', ['Splash', 'Tackle']), setOf('Snorlax', MOVES)]

/** The page at its first menu: Zoroark leads as Scizor. */
function begun(format: string, p2 = foes()) {
  const game = new Gen9Game({ p1: party(), p2 }, format)
  const page = emeraldPage(game, undefined, undefined, `battle-${format}-1`)
  page.live.picked(page.game.channel)
  if (page.battle.live.p1.request?.requestType === 'team') page.play('team 1234', 'default')
  page.feed()
  page.opens(1)
  return page
}

type Page = ReturnType<typeof begun>

/** The species in front on the player's side. */
const inFront = ({ battle }: Page) => battle.live.p1.request?.side?.pokemon[0]?.speciesForme

/** Picks party slot `slot` in the list, and plays the answer with the foe's `p2`. */
function sends(page: Page, slot: number, p2?: string) {
  page.picks('switch', slot)
  const choice = page.chosen.at(-1)?.choice.split('|')[0] ?? ''
  page.play(choice, p2)
  return choice
}

/** The DISGUISEs of part `at`, counted from the last. */
const disguises = ({ game }: Page, at = -1) =>
  (game.parts.at(at) ?? []).filter(({ op }) => op === 'disguise')

describe.each(['gen9randombattle', 'gen9customgame'])('a disguised lead in %s', (format) => {
  it('starts, and the first part holds its DISGUISE', () => {
    const page = begun(format)
    expect(page.game.asked).toEqual(['start'])
    expect(disguises(page)).toEqual([{ op: 'disguise', side: 'near', slot: SCIZOR }])
  })

  // Scene: Zoroark stands as Scizor, and the list holds both.
  it('switches to the member it shows as', () => {
    const page = begun(format)
    expect(sends(page, SCIZOR, 'move 1')).toBe('switch 4')
    expect(inFront(page)).toBe('Scizor')
    expect(disguises(page)).toEqual([])
    page.opens(2)
    // Zoroark took Scizor's row, the last one, so it shows as itself there.
    expect(sends(page, FOX, 'move 1')).toBe('switch 4')
    expect(inFront(page)).toBe('Zoroark')
    expect(disguises(page)).toEqual([{ op: 'disguise', side: 'near', slot: SCIZOR }])
  })

  // Scene: Zoroark faints as Scizor, and the forced list opens.
  it('fills its place after a faint', () => {
    const page = begun(format)
    page.picks('move', 1)
    page.play('move 2', 'move 1')
    expect(page.game.lastOps().at(-1)).toBe('choose')
    page.opens(2)
    page.picks('switch', FOX)
    expect(page.chosen).toHaveLength(1)
    expect(page.game.lastOps().at(-1)).toBe('choose')
    page.opens(3)
    expect(sends(page, GENGAR)).toBe('switch 3')
    expect(inFront(page)).toBe('Gengar')
  })

  // Scene: U-turn takes Zoroark back; the foe has not chosen yet as the list opens.
  it('goes out by a U-turn', () => {
    const page = begun(format, [setOf('Snorlax', ['Splash'])])
    page.picks('move', 2)
    page.play('move 3', 'move 1')
    page.opens(2)
    expect(sends(page, BLISSEY)).toBe('switch 2')
    expect(inFront(page)).toBe('Blissey')
  })

  // Scene: Shadow Tag holds Zoroark, and Showdown refuses the switch.
  it('says that it is trapped, and moves on', () => {
    const tag = { ...setOf('Gothitelle', ['Splash']), ability: 'Shadow Tag' }
    const page = begun(format, [tag])
    page.picks('switch', SCIZOR)
    page.battle.offer('p1', 'switch 4')
    page.feed()
    expect(page.game.lastOps().at(-1)).toBe('choose')
    expect(page.live.progress().phase).not.toBe('stopped')
    page.opens(2)
    page.picks('move', 0)
    expect(page.chosen.at(-1)?.choice).toMatch(/^move 1\|/)
  })
})

// Scene: Zoroark comes back for Scizor. The log says "Scizor" for either, and the server's message
// with the turn comes before the one with the request.
it('waits for the request where the log leaves two answers', () => {
  const page = begun('gen9randombattle')
  page.picks('switch', BLISSEY)
  page.play('switch 2', 'move 1')
  page.opens(2)
  page.picks('switch', FOX)
  const from = page.battle.messages.p1.length
  const parts = page.game.parts.length
  page.battle.choose('switch 2', 'move 1')
  const grew = page.battle.messages.p1.slice(from).map((text) => {
    page.live.receive('battle-gen9randombattle-1', text)
    return page.game.parts.length - parts
  })
  expect(grew[0]).toBe(0)
  expect(grew.at(-1)).toBe(1)
  expect(disguises(page)).toEqual([{ op: 'disguise', side: 'near', slot: SCIZOR }])
})

/** The player's pick goes to Showdown, and the Showdown tab reloads over the turn: the add-on then
 * brings the battle whole. The choice, without its request's ID. */
function reloadsOver(page: Page, slot: number) {
  page.picks('switch', slot)
  const choice = page.chosen.at(-1)?.choice.split('|')[0] ?? ''
  page.battle.choose(choice, 'move 1')
  page.live.rejoin('battle-gen9randombattle-1', { ...page.battle.live.p1 })
  return choice
}

// Scene: a Random Battle, Zoroark as Scizor. Each turn reaches the page by a rejoin alone.
it('keeps the disguise over reloads of the Showdown tab', () => {
  const page = begun('gen9randombattle')
  expect(reloadsOver(page, BLISSEY)).toBe('switch 2')
  expect(inFront(page)).toBe('Blissey')
  page.opens(2)
  expect(reloadsOver(page, FOX)).toBe('switch 2')
  expect(inFront(page)).toBe('Zoroark')
  expect(disguises(page)).toEqual([{ op: 'disguise', side: 'near', slot: SCIZOR }])
  page.opens(3)
  expect(reloadsOver(page, SCIZOR)).toBe('switch 4')
  expect(inFront(page)).toBe('Scizor')
  expect(page.live.progress().phase).not.toBe('stopped')
})

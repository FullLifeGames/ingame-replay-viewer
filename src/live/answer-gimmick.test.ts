// The gimmick a pick takes to Showdown (#252): the word behind the target, what a place may use
// beside the places before it, and why a pick has no answer. Every request comes from @pkmn/sim.
import { describe, expect, it } from 'vitest'

import { aimsAt, answerAll, answerTo, offerOf } from './answer'
import type { Gimmick, PlacePick } from './answer'
import { gameOf, held, requestIn, takes } from '../gen3/live-gimmick-testing'

const move = (slot: number, gimmick?: Gimmick, target?: number): PlacePick => ({
  kind: 'move',
  slot,
  ...(gimmick === undefined ? {} : { gimmick }),
  ...(target === undefined ? {} : { target }),
})

const CHARIZARD = held('Charizard', 'Charizardite X', ['Dragon Claw', 'Protect', 'Roost', 'Splash'])
const SNORLAX = held('Snorlax', 'Normalium Z', ['Body Slam', 'Rest', 'Crunch', 'Splash'])
const NECROZMA = held('Necrozma-Dusk-Mane', 'Ultranecrozium Z', ['Photon Geyser', 'Splash'])
const GARCHOMP = held('Garchomp', '', ['Dragon Claw', 'Splash'])

describe('each gimmick goes out as Showdown takes it', () => {
  it.each<[Gimmick, string, ReturnType<typeof held>]>([
    ['mega', 'gen9nationaldex', CHARIZARD],
    ['ultra', 'gen9nationaldex', NECROZMA],
    ['zmove', 'gen9nationaldex', SNORLAX],
    ['max', 'gen8customgame', GARCHOMP],
    ['terastallize', 'gen9customgame', held('Garchomp', '', ['Dragon Claw'])],
  ])('%s', (word, format, mon) => {
    const game = gameOf([mon, GARCHOMP], format)
    const request = requestIn(game)
    expect(offerOf(request, 0, [])).toBe(word)
    const answer = answerTo(request, { kind: 'move', slot: 0, gimmick: word })
    expect(answer).toEqual({ choice: `move 1 ${word}|${String(request.rqid)}` })
    expect('choice' in answer && takes(game, answer.choice)).toBe(true)
  })

  it('is refused by `gimmick` when the place offers none', () => {
    const request = requestIn(gameOf([GARCHOMP, SNORLAX], 'gen9nationaldex'))
    expect(offerOf(request, 0, [])).not.toBe('mega')
    expect(answerTo(request, { kind: 'move', slot: 0, gimmick: 'mega' })).toEqual({
      reason: 'gimmick',
    })
  })
})

describe('a double’s two places', () => {
  const SECOND = held('Charizard', 'Charizardite Y', ['Dragon Claw', 'Splash'])

  it('keeps the Z-Move for the right once the left has Mega Evolved', () => {
    const game = gameOf([CHARIZARD, SNORLAX], 'gen9nationaldexdoubles')
    const request = requestIn(game)
    const picks = [move(3, 'mega')]
    expect(offerOf(request, 1, picks)).toBe('zmove')
    const answer = answerAll(request, [...picks, move(0, 'zmove', 1)])
    expect('choice' in answer && answer.choice).toMatch(/^move 4 mega, move 1 1 zmove\|/)
    expect('choice' in answer && takes(game, answer.choice)).toBe(true)
  })

  it('offers no second Mega Evolution, and refuses it at its place', () => {
    const request = requestIn(gameOf([CHARIZARD, SECOND], 'gen9nationaldexdoubles'))
    const picks = [move(3, 'mega')]
    expect(offerOf(request, 1, [])).toBe('mega')
    expect(offerOf(request, 1, picks)).toBeUndefined()
    expect(answerAll(request, [...picks, move(1, 'mega')])).toEqual({
      reason: 'gimmick',
      place: 1,
    })
  })
})

const SPLASH = 'Splash'

describe('a Z-Move’s own rules', () => {
  // Scene: Blissey taunts Snorlax, so its plain Splash is disabled and its Z-Splash is not.
  it('answers with a taunted status move as a Z-Move, and not as itself', () => {
    const game = gameOf([SNORLAX, GARCHOMP], 'gen9nationaldex')
    game.choose('move 3', 'move 1')
    const request = requestIn(game)
    expect(answerTo(request, { kind: 'move', slot: 3 })).toEqual({ reason: 'disabled' })
    const answer = answerTo(request, { kind: 'move', slot: 3, gimmick: 'zmove' })
    expect(answer).toEqual({ choice: `move 4 zmove|${String(request.rqid)}` })
    expect('choice' in answer && takes(game, answer.choice)).toBe(true)
  })

  it('is refused by `gimmick` at a move that the crystal makes no Z-Move of', () => {
    const request = requestIn(gameOf([SNORLAX, GARCHOMP], 'gen9nationaldex'))
    expect(answerTo(request, { kind: 'move', slot: 2, gimmick: 'zmove' })).toEqual({
      reason: 'gimmick',
    })
  })
})

describe('where a Z-Move and a Max Move aim', () => {
  const GROUND = held('Garchomp', 'Groundium Z', ['Earthquake', 'Helping Hand'])
  const QUAKE = held('Garchomp', '', ['Earthquake', 'Helping Hand'])
  const ALLY = held('Snorlax', '', ['Body Slam', SPLASH])

  it.each<[Gimmick, string, ReturnType<typeof held>]>([
    ['zmove', 'gen9nationaldexdoubles', GROUND],
    ['max', 'gen8doublescustomgame', QUAKE],
  ])('asks Earthquake as %s for a foe', (word, format, mon) => {
    const game = gameOf([mon, ALLY], format)
    const request = requestIn(game)
    expect(aimsAt(request, 0, 0)).toEqual([])
    expect(aimsAt(request, 0, 0, word)).toContain(1)
    expect(answerAll(request, [move(0, word), move(1)])).toEqual({ reason: 'target', place: 0 })
    const answer = answerAll(request, [move(0, word, 1), move(1)])
    expect('choice' in answer && takes(game, answer.choice)).toBe(true)
  })

  it('asks Helping Hand as Max Guard for no target', () => {
    const game = gameOf([QUAKE, ALLY], 'gen8doublescustomgame')
    const request = requestIn(game)
    expect(aimsAt(request, 0, 1)).toEqual([-2])
    expect(aimsAt(request, 0, 1, 'max')).toEqual([])
    const answer = answerAll(request, [move(1, 'max'), move(1)])
    expect('choice' in answer && answer.choice).toMatch(/^move 2 max, move 2\|/)
    expect('choice' in answer && takes(game, answer.choice)).toBe(true)
  })

  // Scene: Garchomp Dynamaxed a turn ago, so the request offers no Dynamax and its moves are Max Moves.
  it('aims a Dynamaxed Pokémon’s move at the foes alone, without a word', () => {
    const game = gameOf([QUAKE, ALLY], 'gen8doublescustomgame')
    game.choose('move 2 max, move 2', 'move 2, move 2')
    const request = requestIn(game)
    expect(offerOf(request, 0, [])).toBeUndefined()
    expect(aimsAt(request, 0, 0)).toEqual([1, 2])
    const answer = answerAll(request, [move(0, undefined, -2), move(1)])
    expect(answer).toEqual({ reason: 'target', place: 0 })
    const aimed = answerAll(request, [move(0, undefined, 1), move(1)])
    expect('choice' in aimed && aimed.choice).toMatch(/^move 1 1, move 2\|/)
    expect('choice' in aimed && takes(game, aimed.choice)).toBe(true)
  })

  // Scene: Garchomp is taunted while Dynamaxed. Max Guard is what Helping Hand becomes.
  it('reads a Dynamaxed Pokémon’s disabled moves from its Max Moves', () => {
    const request = requestIn(gameOf([QUAKE, ALLY], 'gen8doublescustomgame'))
    const [shown, ...rest] = request.active
    if (!shown?.maxMoves) throw new Error('no Max Moves')
    const maxMoves = shown.maxMoves.map((max, at) => ({ ...max, disabled: at === 1 }))
    const edited = { ...request, active: [{ ...shown, maxMoves }, ...rest] }
    expect(answerAll(edited, [move(1, 'max'), move(1)])).toEqual({ reason: 'disabled', place: 0 })
  })
})

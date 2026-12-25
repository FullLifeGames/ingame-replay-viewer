// The gimmick a pick takes to Showdown (#252): the word behind the target, what a place may use
// beside the places before it, and why a pick has no answer. Every request comes from @pkmn/sim.
import { describe, expect, it } from 'vitest'

import { answerAll, answerTo, offerOf } from './answer'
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

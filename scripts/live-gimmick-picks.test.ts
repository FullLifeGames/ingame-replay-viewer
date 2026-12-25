// The random picks draw a gimmick where the request offers one (#252), and a Tera request of Gen 9
// draws the picks it always drew: the module runs' seeds hang on them.
import { describe, expect, it } from 'vitest'

import { NO_BATTLE, receive } from '../src/live/battle.ts'
import { KNOWN, member, requestLine } from '../src/live/testing.ts'
import { pickChoice, seededRandom } from './live-opponent.ts'

const move = (id: string) => ({ move: id, id, pp: 8, maxpp: 8, target: 'normal' })
const MOVES = [move('outrage'), move('surf'), move('thunder'), move('splash')]
const TEAM = [
  member('Dragonite', { active: true, moves: KNOWN }),
  member('Skarmory', { active: true, moves: KNOWN }),
  member('Zapdos'),
  member('Heatran'),
]

/** The choices of `count` picks by `seed` for a turn whose places offer `offer`. */
function drawn(offer: object, places: number, seed: number, count: number) {
  const active = Array.from({ length: places }, () => ({ moves: MOVES, ...offer }))
  const { request } = receive(NO_BATTLE, requestLine({ active }, TEAM))
  if (request === undefined) throw new Error('no request is open')
  const random = seededRandom(seed)
  return Array.from({ length: count }, () => pickChoice(request, random))
}

describe('the random picks', () => {
  it.each([
    [1, 86, 'move 4|7,move 2|7,move 3 terastallize|7,move 3|7,move 1|7,move 1|7,move 3|7,move 2|7'],
    [
      2,
      10,
      'move 3 -2, move 3 -1|7,move 2 1, move 1 2|7,move 3 2, move 3 2|7,move 2 -2, switch 4|7,' +
        'move 4 1, move 4 1|7,move 2 -2, move 3 1|7,move 3 2, move 4 1|7,move 1 1, move 4 1|7',
    ],
  ])('keep their picks for a Tera request with %d places', (places, seed, picks) => {
    expect(drawn({ canTerastallize: 'Fire' }, places, seed, 8).join(',')).toBe(picks)
  })

  const Z = MOVES.map(({ move: name }) => ({ move: `Z-${name}`, target: 'normal' }))

  it.each([
    ['mega', { canMegaEvo: true }],
    ['ultra', { canUltraBurst: true }],
    ['zmove', { canZMove: Z }],
    [
      'max',
      {
        canDynamax: true,
        maxMoves: { maxMoves: MOVES.map(({ id }) => ({ move: id, target: 'adjacentFoe' })) },
      },
    ],
  ])('draw `%s` where a request offers it, once a side', (word, offer) => {
    for (const places of [1, 2]) {
      const choices = drawn(offer, places, 3, 200)
      expect(choices.some((choice) => choice?.includes(` ${word}`))).toBe(true)
      expect(choices.some((choice) => !choice?.includes(` ${word}`))).toBe(true)
      expect(choices.filter((choice) => choice?.startsWith('default'))).toEqual([])
      expect(choices.filter((choice) => choice?.split(` ${word}`).length === 3)).toEqual([])
    }
  })
})

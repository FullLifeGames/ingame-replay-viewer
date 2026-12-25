// The status line of a menu whose request offers what that menu cannot show (#252): a Z-Move with
// a crystal that the expansion lacks, and the second kind of a place that has two, which Mix and
// Mega allows. The player picks it on Showdown's own buttons.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { gameOf, held, requestIn } from '../../gen3/live-gimmick-testing'
import type { ChooseOperands } from '../../gen3/stream/choose'
import type { PlacePick } from '../../live/answer'
import { menuLines } from './emerald-menu-line'
import { roomWords } from './room-words'

const MEGA = "To Mega Evolve, pick this turn on Showdown's own buttons."
const Z_MOVE = "To use a Z-Move, pick this turn on Showdown's own buttons."

/** The request of a National Dex battle in which the `species`, holding `item`, leads. */
function requestOf(species: string, item: string, format = 'gen9nationaldex') {
  const set = held(species, item, ['Tackle', 'Flamethrower', 'Photon Geyser'])
  return requestIn(gameOf([set, held('Snorlax', 'Normalium Z', ['Tackle'])], format))
}

const offered = (request: Protocol.MoveRequest, active: object): Protocol.MoveRequest =>
  ({ ...request, active: [{ ...request.active[0], ...active }] }) as Protocol.MoveRequest

const menu = (gimmick: ChooseOperands['gimmick']) => ({ back: false, gimmick })

describe('the line of a menu with an offer that it cannot show', () => {
  it.each([
    ['a Mega Evolution', 'Charizard', 'Charizardite X', 'mega'],
    ['a Z-Move', 'Charizard', 'Firium Z', 'zMove'],
    ['Ultra Burst', 'Necrozma-Dusk-Mane', 'Ultranecrozium Z', 'ultraBurst'],
    ['nothing', 'Charizard', 'Leftovers', 'none'],
  ] as const)('says nothing where the menu offers %s', (_, species, item, gimmick) => {
    expect(menuLines(requestOf(species, item), 0, menu(gimmick))).toEqual({})
  })

  it('names Showdown’s buttons for a Z-Move that the menu lacks', () => {
    const request = requestOf('Charizard', 'Firium Z')
    expect(menuLines(request, 0, menu('none'))).toEqual({ open: Z_MOVE })
  })

  // Scene: in Mix and Mega a place can have Ultra Burst and a Z-Move at once.
  it('names them for the second kind of a place', () => {
    const request = offered(requestOf('Necrozma-Dusk-Mane', 'Ultranecrozium Z'), {
      zMoves: [{ name: 'Menacing Moonraze Maelstrom', id: 'x', target: 'normal' }],
    })
    expect(menuLines(request, 0, menu('ultraBurst'))).toEqual({ open: Z_MOVE })
    const both = offered(requestOf('Charizard', 'Charizardite X'), { canUltraBurst: true })
    expect(menuLines(both, 0, menu('ultraBurst'))).toEqual({ open: MEGA })
  })

  it('says nothing for a kind that the first Pokémon took, which Showdown refuses', () => {
    const request = requestOf('Charizard', 'Charizardite X', 'gen9nationaldexdoubles')
    const took: PlacePick[] = [{ kind: 'move', slot: 0, gimmick: 'zmove' }]
    expect(menuLines(request, 1, menu('none'), took)).toEqual({ open: 'Pick for Snorlax.' })
  })

  it('says it after the words of who is asked in a double, of that Pokémon alone', () => {
    const request = requestOf('Charizard', 'Firium Z', 'gen9nationaldexdoubles')
    expect(menuLines(request, 0, menu('none'))).toEqual({ open: `Pick for Charizard. ${Z_MOVE}` })
  })

  it('gives way to the line of a Pokémon with more moves than the game shows', () => {
    const request = requestOf('Charizard', 'Firium Z')
    const moves = request.active[0]?.moves ?? []
    const many = offered(request, { moves: [...moves, ...moves] })
    expect(menuLines(many, 0, menu('none')).open).toBe(
      "Emerald shows 4 of Charizard's 6 moves. Pick another one in your Showdown tab.",
    )
  })

  it('reads the same in the battle room', () => {
    expect(roomWords(MEGA)).toBe(MEGA)
  })
})

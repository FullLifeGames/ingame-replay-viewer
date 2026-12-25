// The status line of a menu whose request offers what Emerald's menu cannot pick yet (#252): Mega
// Evolution, a Z-Move or Ultra Burst, which the player picks on Showdown's own buttons.
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { Gen9Game, setOf } from '../../gen3/live-sim-testing'
import { menuLines } from './emerald-menu-line'
import { roomWords } from './room-words'

const MEGA = "To Mega Evolve, pick this turn on Showdown's own buttons."
const Z_MOVE = "To use a Z-Move, pick this turn on Showdown's own buttons."
const BURST = "To Ultra Burst, pick this turn on Showdown's own buttons."

/** The request of a National Dex battle in which the `species`, holding `item`, leads. */
function requestOf(species: string, item: string, doubles = false): Protocol.MoveRequest {
  const set = { ...setOf(species, ['Tackle', 'Flamethrower', 'Photon Geyser']), item }
  const team = [set, setOf('Snorlax', ['Tackle'])]
  const format = doubles ? 'gen9nationaldexdoubles' : 'gen9nationaldex'
  const game = new Gen9Game({ p1: team, p2: team }, format)
  game.choose('team 12', 'team 12')
  const { request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('no move request is open')
  return request
}

const offered = (request: Protocol.MoveRequest, active: object): Protocol.MoveRequest =>
  ({ ...request, active: [{ ...request.active[0], ...active }] }) as Protocol.MoveRequest

describe('the line of a menu with an offer that Emerald lacks', () => {
  it.each([
    ['a Mega Evolution', 'Charizard', 'Charizardite X', MEGA],
    ['a Z-Move', 'Charizard', 'Firium Z', Z_MOVE],
    ['Ultra Burst', 'Necrozma-Dusk-Mane', 'Ultranecrozium Z', BURST],
  ])('names Showdown’s buttons for %s', (_, species, item, line) => {
    expect(menuLines(requestOf(species, item), 0)).toEqual({ open: line })
  })

  it('says nothing without an offer, and nothing for Terastallization', () => {
    const request = requestOf('Charizard', 'Leftovers')
    expect(menuLines(request, 0)).toEqual({})
    expect(menuLines(offered(request, { canTerastallize: 'Steel' }), 0)).toEqual({})
  })

  it('says it after the words of who is asked in a double, of that Pokémon alone', () => {
    const request = requestOf('Charizard', 'Charizardite X', true)
    expect(menuLines(request, 0)).toEqual({ open: `Pick for Charizard. ${MEGA}` })
    expect(menuLines(request, 1, { back: true })).toEqual({
      open: 'Pick for Snorlax. Z goes back to Charizard.',
    })
  })

  it('gives way to the line of a Pokémon with more moves than the game shows', () => {
    const request = requestOf('Charizard', 'Charizardite X')
    const moves = request.active[0]?.moves ?? []
    const many = offered(request, { moves: [...moves, ...moves] })
    expect(menuLines(many, 0).open).toBe(
      "Emerald shows 4 of Charizard's 6 moves. Pick another one in your Showdown tab.",
    )
  })

  it('reads the same in the battle room', () => {
    expect(roomWords(MEGA)).toBe(MEGA)
  })
})

import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { LiveGame, setOf } from './live-testing'
import { withOwnMoves } from './own-moves'

/** The player's Team Preview request and the first one for a move, in a battle against Starmie. */
function requests(near: Parameters<typeof setOf>[], lead: string) {
  const foe = setOf('Starmie', ['Recover', 'Surf', 'Splash', 'Psychic'])
  const game = new LiveGame({ p1: near.map((set) => setOf(...set)), p2: [foe] })
  const preview = game.live.p1.request
  game.battle.choose('p1', lead)
  game.battle.choose('p2', 'team 1')
  game.battle.sendUpdates()
  const { request } = game.live.p1
  if (request?.requestType !== 'move') throw new Error('p1 has no move to choose')
  return { preview, request }
}

const movesOf = ({ side }: Protocol.MoveRequest) => side.pokemon.map(({ moves }) => moves)

describe('withOwnMoves', () => {
  const IMPOSTER = { ability: 'Imposter' }

  // Scene: the player leads with the second of two alike, and it copies Starmie.
  it('gives a leading Imposter the moves it had at Team Preview', () => {
    const { preview, request } = requests(
      [
        ['Mew', ['Transform', 'Splash'], IMPOSTER],
        ['Mew', ['Transform', 'Roost'], IMPOSTER],
      ],
      'team 2',
    )
    expect(movesOf(request)[0]).toEqual(['recover', 'surf', 'splash', 'psychic'])
    const own = withOwnMoves(request, preview)
    expect(movesOf(own)).toEqual([
      ['transform', 'roost'],
      ['transform', 'splash'],
    ])
    // The list in place shows the PP of the copies.
    expect(own.active[0]?.moves).toEqual([])
  })

  it('leaves a team with its own moves, and one with no preview, as they are', () => {
    const { preview, request } = requests(
      [
        ['Mew', ['Roost']],
        ['Snorlax', ['Splash']],
      ],
      'team 2',
    )
    expect(withOwnMoves(request, preview)).toEqual(request)
    expect(withOwnMoves(request, undefined)).toBe(request)
  })
})

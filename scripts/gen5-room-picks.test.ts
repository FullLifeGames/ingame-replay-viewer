import { describe, expect, it } from 'vitest'

import { LIVE_TEAMS, startedBattle } from '../src/gen5/backend/live-testing'
import { optionFor, pickFor, practicePrng, ROOM_SAID } from './gen5-room-picks'

describe("the picks of the run in Showdown's battle room (#247)", () => {
  const { request } = startedBattle(LIVE_TEAMS)
  const prng = practicePrng(7)
  const many = (kind: 'move' | 'switch', not?: string) =>
    new Set(Array.from({ length: 60 }, () => pickFor(request, kind, prng, not)?.choice))

  it('picks of the kind it is asked for', () => {
    expect([...many('move')].sort()).toEqual(['move 1', 'move 2', 'move 3', 'move 4'])
    expect([...many('switch')].sort()).toEqual(['2', '3', '4', '5', '6'].map((n) => `switch ${n}`))
  })

  // Scene: the player clicked move 2 on Showdown, and the game picks another.
  it('leaves out the pick made on Showdown', () => {
    expect(many('move', 'move 2')).not.toContain('move 2')
  })

  it('switches no Pokémon that a foe may trap', () => {
    const [front, ...rest] = request.active
    const active = [{ ...front, maybeTrapped: true }, ...rest]
    expect(pickFor({ ...request, active } as typeof request, 'switch', prng)).toBeUndefined()
  })

  // Scene: the run with the sceneries plays moves and a Pokémon by name (#273).
  it('finds the answer with a move or a Pokémon by its ID', () => {
    const moves = request.active[0]?.moves ?? []
    expect(moves.map(({ id }) => optionFor(request, id).choice)).toEqual([...many('move')].sort())
    const [, second] = request.side.pokemon
    const species = second?.speciesForme.toLowerCase().replace(/[^a-z0-9]/g, '') ?? ''
    expect(optionFor(request, species)).toMatchObject({
      choice: 'switch 2',
      game: { kind: 'switch', place: 1 },
    })
    expect(() => optionFor(request, 'splosh')).toThrow('the request takes no splosh')
  })

  it('knows what the room says', () => {
    expect(ROOM_SAID).toEqual({
      own: 'You picked on Showdown. Waiting for the other player. A pick here replaces it.',
      sent: 'Sent to Showdown. Waiting for the other player.',
      kept: 'Black 2 stays in this browser for the next battle.',
      turnBelow: "Pick below, on Showdown's buttons.",
      nextBelow: "Pick your next Pokémon below, on Showdown's buttons.",
      ownBelow: 'You picked on Showdown. Waiting for the other player.',
      held: 'Your pick stands. Waiting for the other player. A pick here replaces it.',
      heldBelow: 'Your pick stands. Waiting for the other player.',
      catching: "Black 2 is catching up. Pick on Showdown's buttons meanwhile.",
    })
  })
})

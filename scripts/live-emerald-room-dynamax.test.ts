// The Dynamax of a whole battle of Gen 8's Random Battle in the battle room, judged against the
// server's log (#259).
import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import { WHOLE_CHECKS, wholeChecks } from './live-emerald-room-checks.ts'
import { type Booked, bookedOf, dynamaxFaults, madeIn } from './live-emerald-room-whole.ts'

const pick = (turn: number, name: string, more: Partial<Booked> = {}): Booked => ({
  turn,
  rqid: turn,
  place: 0,
  forced: false,
  by: 'p1',
  made: { kind: 'move', name },
  from: 0,
  ...more,
})

const PICKS = [pick(1, 'Bulk Up'), pick(2, 'Surf')]

// Scene: a whole Gen 8 Random Battle must have a Dynamax that the game picked.
describe('the Dynamax of a whole battle', () => {
  const DYNAMAXED = [
    '|turn|1',
    '|-start|p2a: Onix|Dynamax',
    '|turn|2',
    '|-start|p1a: Gogoat|Dynamax',
    '|move|p1a: Gogoat|Max Overgrowth|p2a: Onix',
    '|turn|3',
    '|move|p1a: Gogoat|Max Overgrowth|p2a: Onix',
    '|win|Alice',
  ]
  const max = (turn: number) => pick(turn, 'Max Overgrowth', { gimmick: 'max' })

  it('passes a pick of Dynamax that the log of its turn holds', () => {
    expect(dynamaxFaults(DYNAMAXED, [pick(1, 'Bulk Up'), max(2)])).toEqual([])
  })

  it('misses a battle whose log holds no Dynamax that the game picked', () => {
    expect(dynamaxFaults(DYNAMAXED, PICKS)).toEqual(['the game picked no Dynamax'])
    expect(dynamaxFaults(DYNAMAXED, [max(1)])).toEqual([
      'turn 1: the game picked a Dynamax, and the log of that turn lacks it',
    ])
    expect(dynamaxFaults(DYNAMAXED, [max(3)])).toHaveLength(1)
  })

  it('takes the pick that stood after a refusal', () => {
    expect(dynamaxFaults(DYNAMAXED, [max(2), pick(2, 'Bulk Up')])).toEqual([
      'the game picked no Dynamax',
    ])
  })

  const shown = (canDynamax?: boolean) =>
    ({
      requestType: 'move',
      rqid: 4,
      active: [
        {
          ...(canDynamax === undefined ? {} : { canDynamax }),
          moves: [{ name: 'Flare Blitz', id: 'flareblitz' }],
          maxMoves: [{ id: 'gmaxwildfire' }],
        },
      ],
    }) as unknown as Protocol.Request

  it('names a move under Dynamax by its Max Move, as the log does', () => {
    expect(madeIn(shown(true), 'move 1 max|4', 0).name).toBe('G-Max Wildfire')
    expect(madeIn(shown(), 'move 1|4', 0).name).toBe('G-Max Wildfire')
    expect(madeIn(shown(true), 'move 1|4', 0).name).toBe('Flare Blitz')
    const sent = { request: shown(true), turn: 1, from: 0, doubles: false }
    expect(bookedOf({ ...sent, choice: 'move 1 max|4' })).toMatchObject([
      { gimmick: 'max', made: { kind: 'move', name: 'G-Max Wildfire' } },
    ])
    expect(bookedOf({ ...sent, choice: 'move 1|4' })[0]).not.toHaveProperty('gimmick')
  })

  // Scene: a Dynamaxed Sylveon with Pixilate uses Hyper Voice. The request names Max Strike, by the
  // move's own type, and the log writes the Max Move of the type that Pixilate gives it (#271).
  it('names a Max Strike by the type that the Pokémon’s ability gives it', () => {
    const sylveon = (ability: string) =>
      ({
        requestType: 'move',
        rqid: 4,
        active: [
          { moves: [{ name: 'Hyper Voice', id: 'hypervoice' }], maxMoves: [{ id: 'maxstrike' }] },
        ],
        side: { pokemon: [{ ability }] },
      }) as unknown as Protocol.Request
    expect(madeIn(sylveon('pixilate'), 'move 1|4').name).toBe('Max Starfall')
    expect(madeIn(sylveon('cutecharm'), 'move 1|4').name).toBe('Max Strike')
  })

  it('is a check of Gen 8’s whole battle alone', () => {
    expect(wholeChecks(['max'])).toContain('gimmick')
    expect(wholeChecks([])).toEqual(WHOLE_CHECKS)
  })
})

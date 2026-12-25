import type { Protocol } from '@pkmn/protocol'
import { describe, expect, it } from 'vitest'

import type { PlacePick } from '../../live/answer'
import { SAID } from '../practice/live-said'
import { doubleGame } from './emerald-testing'
import { nextStep, type Round, roundAt } from './emerald-round'

const game = doubleGame()
game.choose('team 1234', 'team 1234')
const { log, request } = game.live.p1
if (request === undefined) throw new Error('no request is open')

const PSYCHIC: PlacePick = { kind: 'move', slot: 0, target: 1 }
const SPLASH: PlacePick = { kind: 'move', slot: 2 }
const round = (picks: readonly PlacePick[]): Round => ({ request, log, picks })

describe('the step after a menu’s end (#251)', () => {
  it('asks the next place, then gives the whole answer', () => {
    expect(nextStep(round([]), 0, { pick: PSYCHIC })).toEqual({ picks: [PSYCHIC] })
    expect(nextStep(round([PSYCHIC]), 1, { pick: SPLASH })).toEqual({
      choice: `move 1 1, move 3|${String(request.rqid)}`,
    })
  })

  it('keeps the earlier picks beside a pick with no answer', () => {
    const aimless: PlacePick = { kind: 'move', slot: 0 }
    expect(nextStep(round([PSYCHIC]), 1, { pick: aimless })).toEqual({
      picks: [PSYCHIC],
      line: SAID.reasons.target,
    })
    expect(nextStep(round([PSYCHIC]), 1, { line: 'A line.' })).toEqual({
      picks: [PSYCHIC],
      line: 'A line.',
    })
  })

  it('forgets the picks after B', () => {
    expect(nextStep(round([PSYCHIC]), 1, { back: true })).toEqual({ picks: [] })
  })
})

describe('the picks that stand for the open request (#251)', () => {
  const picksAt = (last: Round | undefined, open: Protocol.Request, at: string) =>
    roundAt({ request: open, log: at }, last)?.picks
  const kept = round([PSYCHIC])
  const again = { ...request, rqid: 99 }

  it('stand for the same request and for the same decision under a new ID', () => {
    expect(picksAt(kept, request, log)).toEqual([PSYCHIC])
    expect(picksAt(kept, again, log)).toEqual([PSYCHIC])
    expect(picksAt(undefined, request, log)).toEqual([])
  })

  // Scene: both Pokémon slept through the turn, so the next request reads like the last one.
  it('stand for no request of a later turn, though it reads the same', () => {
    expect(picksAt(kept, again, `${log}|turn|2\n`)).toEqual([])
  })

  it('are none while no request is open', () => {
    expect(roundAt({ request: undefined, log }, kept)).toBeUndefined()
  })

  it('stand for no other decision at the same log', () => {
    const other = { ...again, noCancel: true } as unknown as Protocol.Request
    expect(picksAt(kept, other, log)).toEqual([])
  })
})

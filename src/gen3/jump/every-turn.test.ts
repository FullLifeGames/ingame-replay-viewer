// The jump to a turn over every turn of every test replay, from both sides (#217): the catch-up
// leaves the state that the whole replay leaves there, and the replay goes on from TURN with its
// own instructions.
import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build'
import { DOUBLES_REPLAYS, REPLAYS } from '../../script/testing'
import { buildGen3Stream } from '../backend'
import { decodeStream } from '../stream/decode'
import { encodeStream } from '../stream/encode'
import { openAt, streamFromTurn, turnsOf } from './index'
import { compareAt, turnsIn } from './testing'

describe.each([...REPLAYS, ...DOUBLES_REPLAYS])('the stream of $id', ({ log }) => {
  describe.each(['p1', 'p2'] as const)('with %s near', (near) => {
    const { bytes } = buildGen3Stream(buildBattleScript(log, near))
    const stream = decodeStream(bytes)
    const last = turnsOf(bytes)

    it('opens at each turn with the state it has there', () => {
      const turns = turnsIn(stream)
      expect(turns).toEqual(Array.from({ length: last }, (_, before) => before + 1))
      expect(last).toBeGreaterThan(0)
      for (const turn of turns) {
        const { whole, jump, goesOn, shared } = compareAt(stream, turn)
        expect(jump, `turn ${String(turn)}`).toEqual(whole)
        expect(shared, `turn ${String(turn)}`).toEqual([])
        expect({ turn, goesOn }).toEqual({ turn, goesOn: true })
      }
    })

    it('keeps its bytes when read and written, and opens at its last turn in bytes', () => {
      expect(encodeStream(stream)).toEqual(bytes)
      const opened = openAt(stream, last)
      const jump = streamFromTurn(bytes, last)
      expect(decodeStream(jump.bytes)).toEqual(opened.stream)
      expect(jump.opening).toBe(opened.opening)
    })
  })
})

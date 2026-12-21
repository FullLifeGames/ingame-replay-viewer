// Emerald's streams seen from player 2's side (#215): each test replay builds, decodes and puts
// player 2's trainer and party on the near side, so the game's own result goes to the right one.

import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../script/build'
import { DOUBLES_REPLAYS, REPLAYS } from '../script/testing'
import type { Player } from '../script/types'
import { buildGen3Stream } from './backend'
import { decodeStream } from './stream/decode'
import type { OUTCOME } from './stream/format'

type Outcome = keyof typeof OUTCOME

const streamOf = (log: string, near: Player) =>
  decodeStream(buildGen3Stream(buildBattleScript(log, near)).bytes)

/** The player's name as the log's intro gives it. */
function nameIn(log: string, player: Player): string {
  const name = new RegExp(`^\\|player\\|${player}\\|([^|\\n]+)`, 'm').exec(log)?.[1]
  if (name === undefined) throw new Error(`the log names no ${player}`)
  return name
}

/** The outcome the log's result gives a viewer who stands on player 2's side. */
function outcomeForP2(log: string): Outcome {
  if (/^\|tie(\||$)/m.test(log)) return 'tie'
  const winner = /^\|win\|(.*)$/m.exec(log)?.[1]
  if (winner === nameIn(log, 'p2')) return 'nearWon'
  return winner === nameIn(log, 'p1') ? 'farWon' : 'unknown'
}

describe.each([...REPLAYS, ...DOUBLES_REPLAYS])(
  'the stream of $id with player 2 near',
  ({ log }) => {
    const usual = streamOf(log, 'p1')
    const flipped = streamOf(log, 'p2')

    it("has player 2's trainer and party on the near side and player 1's on the far one", () => {
      expect(flipped.trainers.near.name).toBe(usual.trainers.far.name)
      expect(flipped.trainers.far.name).toBe(usual.trainers.near.name)
      expect(flipped.parties).toEqual({ near: usual.parties.far, far: usual.parties.near })
    })

    it('gives the result to the side the log names', () => {
      const ends = flipped.instructions.flatMap((op) => (op.op === 'end' ? [op.outcome] : []))
      expect(ends).toEqual([outcomeForP2(log)])
    })
  },
)

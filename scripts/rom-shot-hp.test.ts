import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { buildGen3Stream } from '../src/gen3/backend.ts'
import { readState } from '../src/gen3/jump/state.ts'
import { decodeStream } from '../src/gen3/stream/decode.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import { DUGTRIO, streamOf } from '../src/gen3/stream/testing.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { readReplay } from '../src/script/replay.ts'

import { hpChanges } from './rom-shot-hp.ts'
import { REPLAY_DIR, replayFile, withEveryTestReplay } from './rom-shot-replays.ts'

/** Every test replay by its id. */
const IDS = withEveryTestReplay([]).filter((name) => /^\d+$/.test(name))

const hp = (side: 'near' | 'nearRight', left: number): Instruction => ({ op: 'hp', side, hp: left })
const maxHp = (side: 'near' | 'nearRight', slot: number, max: number): Instruction => ({
  op: 'maxHp',
  side,
  slot,
  maxHp: max,
  hp: max,
})
const sendOut = (side: 'near' | 'nearRight', slot: number): Instruction => ({
  op: 'sendOut',
  side,
  slot,
  hp: 100,
  status: 'none',
})

/** The maxima by the jump's rule, which the ROM's own tests hold. */
const byTheJump = (stream: Stream) =>
  hpChanges(stream).map(({ at, position }) => readState(stream, at).places[position]?.maxHp)

const maximaOf = (stream: Stream) => hpChanges(stream).map((change) => change.maxHp)

describe('the max HP of an HP change', () => {
  it.each(IDS)('is the one the jump reads in %s', (id) => {
    const { log } = readReplay(JSON.parse(readFileSync(join(REPLAY_DIR, replayFile(id)), 'utf8')))
    const stream = decodeStream(buildGen3Stream(buildBattleScript(log)).bytes)

    expect(maximaOf(stream).length).toBeGreaterThan(0)
    expect(maximaOf(stream)).toEqual(byTheJump(stream))
  })

  // A disguised Zoroark at the right plays by the slot of the mon beside it.
  it('stays with each of two mons that share a party slot, and with a slot on the bench', () => {
    const stream = streamOf([
      sendOut('nearRight', 0),
      sendOut('near', 1),
      maxHp('nearRight', 1, 219),
      { op: 'switchIn', side: 'nearRight', slot: 1, hp: 219, status: 'none' },
      hp('near', 90),
      hp('nearRight', 80),
      maxHp('near', 0, 301),
      { op: 'illusionOff', side: 'nearRight', slot: 0 },
      hp('nearRight', 70),
      { op: 'switchIn', side: 'near', slot: 1, hp: 60, status: 'none' },
      hp('near', 50),
      { op: 'end', outcome: 'tie' },
    ])

    expect(DUGTRIO.maxHp).toBe(100)
    expect(maximaOf(stream)).toEqual([100, 219, 301, 219])
    expect(maximaOf(stream)).toEqual(byTheJump(stream))
  })

  it('leaves out an HP at a position no mon has come to', () => {
    expect(hpChanges(streamOf([hp('near', 10), { op: 'end', outcome: 'tie' }]))).toEqual([])
  })
})

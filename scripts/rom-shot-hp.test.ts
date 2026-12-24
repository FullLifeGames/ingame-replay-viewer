import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { buildGen3Stream } from '../src/gen3/backend.ts'
import { readState } from '../src/gen3/jump/state.ts'
import { decodeStream } from '../src/gen3/stream/decode.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import { DUGTRIO, streamOf } from '../src/gen3/stream/testing.ts'
import { moveOf } from '../src/gen3/tables/lookup.ts'
import { buildBattleScript } from '../src/script/build.ts'
import { readReplay } from '../src/script/replay.ts'

import { hpChanges } from './rom-shot-hp.ts'
import { REPLAY_DIR, replayFile, withEveryTestReplay } from './rom-shot-replays.ts'

/** Every test replay by its id. */
const IDS = withEveryTestReplay([]).filter((name) => /^\d+$/.test(name))

type Near = 'near' | 'nearRight'

const hp = (side: Near, left: number): Instruction => ({ op: 'hp', side, hp: left })
const maxHp = (side: Near, slot: number, max: number): Instruction => ({
  op: 'maxHp',
  side,
  slot,
  maxHp: max,
  hp: max,
})
const enter = (side: Near, slot: number): Instruction => ({
  op: 'switchIn',
  side,
  slot,
  hp: 100,
  status: 'none',
})
const sendOut = (side: Near, slot: number): Instruction => ({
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

  // A disguised Zoroark at the right plays by the slot of the mon beside it. Its ILLUSION_OFF leaves
  // that slot to the mon that stays.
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
    expect(maximaOf(stream)).toEqual([100, 219, 301, 100])
    expect(maximaOf(stream)).toEqual(byTheJump(stream))
  })

  // The mon at the left has a maximum of 100, the one that joins its slot at the right one of 219,
  // which the slot holds from then on.
  const shared: readonly Instruction[] = [
    sendOut('nearRight', 0),
    sendOut('near', 1),
    maxHp('nearRight', 1, 219),
    enter('nearRight', 1),
  ]

  /** The maximum that `side` finds in slot 1 as it enters again after `ops`. */
  const slotAfter = (side: Near, ops: readonly Instruction[]) => {
    const all = [...shared, ...ops, enter(side, 1), hp(side, 50)]
    const stream = streamOf([...all, { op: 'end', outcome: 'tie' }])
    expect(maximaOf(stream)).toEqual(byTheJump(stream))
    return maximaOf(stream).at(-1)
  }

  it.each(['faint', 'withdraw'] as const)('gives a shared slot to the one a %s leaves', (op) => {
    expect(slotAfter('nearRight', [{ op, side: 'nearRight' }])).toBe(100)
    expect(slotAfter('near', [hp('near', 90), { op, side: 'near' }])).toBe(219)
  })

  it('leaves a shared slot alone where the partner has no HP left', () => {
    const ops: Instruction[] = [hp('near', 0), { op: 'faint', side: 'nearRight' }]
    expect(slotAfter('nearRight', [hp('nearRight', 80), ...ops])).toBe(100)
  })

  const side = 'nearRight'
  it.each<Instruction>([
    { op: 'tera', side, teraType: 1 },
    { op: 'dynamax', side },
    { op: 'dynamaxEnd', side },
    { op: 'megaEvolve', side, species: 1 },
    { op: 'formChange', side, species: 1, look: 'change', lasting: false },
  ])('writes the maximum of the mon that $op redraws into its slot', (redraw) => {
    expect(slotAfter('near', [hp('near', 90), redraw])).toBe(219)
  })

  it('writes nothing for a form change with no look', () => {
    const change = { op: 'formChange', side, species: 1, look: 'none', lasting: false } as const
    expect(slotAfter('near', [hp('near', 90), change])).toBe(100)
  })

  const allySwitch = (user: Near): Instruction => ({
    op: 'move',
    user,
    target: user,
    move: moveOf('Ally Switch').number,
    animTurn: 0,
  })

  it.each(['near', 'nearRight'] as const)(
    'moves both with the Ally Switch of %s, and leaves a shared slot the left one',
    (user) => {
      expect(slotAfter('near', [hp('near', 90), allySwitch(user)])).toBe(219)
      const ops = [allySwitch(user), hp('near', 70), hp('nearRight', 60)]
      const stream = streamOf([...shared, ...ops, { op: 'end', outcome: 'tie' }])
      expect(maximaOf(stream)).toEqual([219, 100])
      expect(maximaOf(stream)).toEqual(byTheJump(stream))
    },
  )

  it('leaves a fainted position its maximum when a MAX_HP names its slot', () => {
    const ops: Instruction[] = [{ op: 'faint', side }, maxHp(side, 1, 500), hp(side, 0)]
    const stream = streamOf([...shared, ...ops, { op: 'end', outcome: 'tie' }])
    expect(maximaOf(stream)).toEqual([219])
    expect(maximaOf(stream)).toEqual(byTheJump(stream))
  })

  it('leaves out an HP at a position no mon has come to', () => {
    expect(hpChanges(streamOf([hp('near', 10), { op: 'end', outcome: 'tie' }]))).toEqual([])
  })
})

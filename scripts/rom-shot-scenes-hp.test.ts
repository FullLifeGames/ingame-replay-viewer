// The scenes of a stream with a replay's real HP (#218): the near HP numbers after the leads, and the
// HP bar on a maximum that MAX_HP gave.
import { describe, expect, it } from 'vitest'

import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import { streamOf } from '../src/gen3/stream/testing.ts'

import { SCREEN } from './rom-shot-probes.ts'
import { scenesOf } from './rom-shot-scenes.ts'

const named = (instructions: readonly Instruction[], name: string) =>
  scenesOf(streamOf(instructions)).find((scene) => scene.name === name)

describe('the scenes of a stream with real HP', () => {
  it("expects digits in the place of the near HP numbers where the stream shows the near side's HP numbers (#218)", () => {
    const stream = streamOf([
      { op: 'intro' },
      { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' },
      { op: 'sendOut', side: 'near', slot: 0, hp: 100, status: 'none' },
      { op: 'end', outcome: 'tie' },
    ])
    const checkOf = (shown: Stream) =>
      scenesOf(shown).find(({ name }) => name === 'send-outs')?.check

    expect(checkOf({ ...stream, hpNumbers: true })).toEqual({
      probe: 'text',
      shot: 'send-outs',
      region: SCREEN.nearHpDigits,
      background: 0xffffde,
    })
  })

  // A double's healthbox shows the bar in the numbers' place, with or without the flag.
  it("keeps the bars of a double's leads under the flag", () => {
    const leads = (['farRight', 'far', 'nearRight', 'near'] as const).map(
      (side, at) => ({ op: 'sendOut', side, slot: 1 - (at % 2), hp: 100, status: 'none' }) as const,
    )
    const stream = { ...streamOf([{ op: 'intro' }, ...leads]), battleType: 'double' } as const
    const sent = (shown: Stream) => scenesOf(shown).find(({ name }) => name === 'send-outs')

    expect(sent({ ...stream, hpNumbers: true })?.check.probe).toBe('all')
    expect(sent({ ...stream, hpNumbers: true })).toEqual(sent(stream))
  })

  it('fills the bar on the max HP that a MAX_HP gave the mon on the field (#218)', () => {
    const filledAfter = (...before: Instruction[]) =>
      named(
        [
          { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' },
          ...before,
          { op: 'hp', side: 'far', hp: 50 },
          { op: 'end', outcome: 'tie' },
        ],
        'first-hp',
      )?.check
    const doubled = { op: 'maxHp', side: 'far', maxHp: 200, hp: 200 } as const

    expect(filledAfter({ ...doubled, slot: 0 })).toMatchObject({ filled: 12 })
    expect(filledAfter({ ...doubled, slot: 1 })).toMatchObject({ filled: 24 })
  })
})

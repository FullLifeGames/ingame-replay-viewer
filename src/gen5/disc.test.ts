import { describe, expect, it } from 'vitest'

import { DRAWN_LINE, discSteps, discWrites, STAGE_LIMIT, stageChecks } from './disc.ts'
import { STAGE } from './disc.fixtures.ts'

// Every address, offset, size and value here is invented (disc.fixtures.ts). The expected hops are
// worked out by hand from the fixture: BtlvEffect.stage at 0x28; srt at 0x18 with an SRTMatrix of
// 0x1e bytes whose scale lies at 0x12, so ground 0's scale at 0x2a and ground 1's at 0x48; each
// scale word two bytes wide.

const EFFECT = STAGE.effect.address
const MASH = { buttons: ['A'], every: 4, hold: 2 } as const
const FILM = { background: 'studio_11_1', style: 'single' } as const

const scaleCheck = (ground: number, axis: string, at: number) => ({
  name: `ground${String(ground)}.scale.${axis}`,
  address: EFFECT,
  hops: [0x28, at],
  width: 2,
  oneOf: [0x80],
})

// Scene: the page follows sBtlvEffect → stage → srt[ground].scale; the until waits for the scale
// BtlvStage_Create gives a single's grounds, so a layout read wrong fails by name and writes
// nothing, and the write shrinks both grounds to nothing.
describe('the hide of the pale disc', () => {
  it('waits for both pointers and the scale of a single on each ground', () => {
    expect(stageChecks(STAGE)).toEqual([
      { name: 'sBtlvEffect', address: EFFECT, width: 4, mainRamPointer: true },
      { name: 'effect.stage', address: EFFECT, hops: [0x28], width: 4, mainRamPointer: true },
      scaleCheck(0, 'x', 0x2a),
      scaleCheck(0, 'y', 0x2c),
      scaleCheck(0, 'z', 0x2e),
      scaleCheck(1, 'x', 0x48),
      scaleCheck(1, 'y', 0x4a),
      scaleCheck(1, 'z', 0x4c),
    ])
  })

  it("writes each ground's scale to zero, its three words and nothing else", () => {
    expect(discWrites(STAGE)).toEqual([
      {
        kind: 'bytes',
        field: 'ground0.scale',
        address: EFFECT,
        hops: [0x28, 0x2a],
        bytes: [0, 0, 0, 0, 0, 0],
      },
      {
        kind: 'bytes',
        field: 'ground1.scale',
        address: EFFECT,
        hops: [0x28, 0x48],
        bytes: [0, 0, 0, 0, 0, 0],
      },
    ])
  })

  it('gives a film set of a single until stage with the mash, then write hide-disc', () => {
    expect(discSteps(STAGE, FILM, MASH)).toEqual({
      steps: [
        {
          kind: 'until',
          name: 'stage',
          checks: stageChecks(STAGE),
          holdFor: 1,
          limit: STAGE_LIMIT,
          mash: MASH,
        },
        { kind: 'write', name: 'hide-disc', writes: discWrites(STAGE) },
      ],
      line: 'disc: hidden in a film set',
    })
    const [until] = discSteps(STAGE, FILM, undefined).steps
    expect(until).not.toHaveProperty('mash')
  })

  // Scene: the default keeps every frame of #161; a double's grounds are larger and stay.
  it('gives a background outside the film sets and a double no step', () => {
    const none = { steps: [], line: DRAWN_LINE }
    expect(DRAWN_LINE).toBe('disc: as the game draws it')
    expect(discSteps(STAGE, { ...FILM, background: 'castelia_city_gym' }, MASH)).toEqual(none)
    expect(discSteps(STAGE, { ...FILM, style: 'double' }, MASH)).toEqual(none)
  })

  it('throws by name on a stage without a ground scale', () => {
    const { SRTMatrix } = STAGE.layouts
    const fields = Object.fromEntries(
      Object.entries(SRTMatrix.fields).filter(([name]) => name !== 'scale.y'),
    )
    const odd = { ...STAGE, layouts: { ...STAGE.layouts, SRTMatrix: { ...SRTMatrix, fields } } }
    expect(() => stageChecks(odd)).toThrow('the stage has no SRTMatrix.scale.y')
  })
})

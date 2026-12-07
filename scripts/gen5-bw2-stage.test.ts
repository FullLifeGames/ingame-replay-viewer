import { describe, expect, it } from 'vitest'

import { stageNumbers, stageRelations } from './gen5-bw2-stage'
import { STAGE_INPUT } from './gen5-bw2-stage.fixtures'

const swap = (role: keyof typeof STAGE_INPUT, from: string, to: string) => {
  if (!STAGE_INPUT[role].includes(from)) throw new Error(`the fixture's ${role} lacks ${from}`)
  return { ...STAGE_INPUT, [role]: STAGE_INPUT[role].replace(from, to) }
}

// Every address, offset, size and value here is invented (gen5-bw2-stage.fixtures.ts).

// Scene: the pale disc under each Pokémon in a film set is a ground of the battle view's stage,
// and the page reaches its scale from sBtlvEffect through BtlvEffect.stage and BtlvStage.srt by
// the layouts the reader gives (#182).
describe('stageNumbers', () => {
  it('finds the symbol, the chain to the grounds and FX32_ONE by name', () => {
    const { effect, layouts, constants } = stageNumbers(STAGE_INPUT)
    expect(effect).toEqual({
      name: 'sBtlvEffect',
      kind: 'bss',
      address: 0x0221d0c8,
      module: 'ov168',
    })
    expect(layouts.BtlvEffect).toMatchObject({ size: 0x14, upTo: 'stage' })
    expect(layouts.BtlvEffect.fields.stage).toEqual({ offset: 0x10, size: 4 })
    expect(layouts.BtlvStage).toMatchObject({ size: 0x4c, upTo: 'srt' })
    expect(layouts.BtlvStage.fields.srt).toEqual({ offset: 0x10, size: 0x3c })
    expect(constants).toEqual({ FX32_ONE: 0x100 })
  })

  it('lays out a whole SRTMatrix in the widths of fx32', () => {
    expect(stageNumbers(STAGE_INPUT).layouts.SRTMatrix).toEqual({
      size: 0x1e,
      align: 2,
      fields: {
        scale: { offset: 0x00, size: 6 },
        'scale.x': { offset: 0x00, size: 2 },
        'scale.y': { offset: 0x02, size: 2 },
        'scale.z': { offset: 0x04, size: 2 },
        rotation: { offset: 0x06, size: 0x12 },
        'rotation.m': { offset: 0x06, size: 0x12 },
        translation: { offset: 0x18, size: 6 },
        'translation.x': { offset: 0x18, size: 2 },
        'translation.y': { offset: 0x1a, size: 2 },
        'translation.z': { offset: 0x1c, size: 2 },
      },
    })
  })

  it('throws by name on a member, a symbol or a value it lacks', () => {
    expect(() => stageNumbers(swap('stageC', 'srt[2]', 'grounds[2]'))).toThrow(
      'the struct BtlvStage has no member srt',
    )
    expect(() => stageNumbers(swap('effectC', '*stage;', '*floor;'))).toThrow(
      'the struct BtlvEffect has no member stage',
    )
    expect(() => stageNumbers(swap('g3dH', 'VecFx32 scale;', 'VecFx32 size;'))).toThrow(
      'SRTMatrix lacks scale, scale.x, scale.y, scale.z',
    )
    expect(() =>
      stageNumbers(swap('effectSymbols', 'sBtlvEffect kind:bss', 'sBtlvEffect kind:data')),
    ).toThrow('sBtlvEffect is no bss symbol of ov168')
    expect(() => stageNumbers(swap('fxH', '((fx32)0x00000100L)', '(1 << FX32_SHIFT)'))).toThrow(
      'no #define FX32_ONE as a cast of a plain number',
    )
  })
})

// Scene: a layout read wrong would write the hide into another member; the source's own comments
// and the stage's shape catch it before a run (scripts/gen5-bw2-battle-real.test.ts runs these on
// the real numbers).
describe('stageRelations', () => {
  const sources = { effectC: STAGE_INPUT.effectC, stageC: STAGE_INPUT.stageC }

  it('finds none broken on the fixture', () => {
    expect(stageRelations(stageNumbers(STAGE_INPUT), sources)).toEqual([])
  })

  it('names each broken relation and no number', () => {
    const moved = { ...sources, stageC: sources.stageC.replace('// 0x10', '// 0x14') }
    const stage = stageNumbers(swap('stageC', 'srt[2]', 'srt[3]'))
    const outside = { ...stage, effect: { ...stage.effect, address: 0x01ff8200 } }
    const wide = { ...outside, constants: { FX32_ONE: 0x10000 } }
    expect(stageRelations(wide, moved)).toEqual([
      "BtlvStage.srt at its comment's offset",
      'srt holds two grounds',
      'FX32_ONE fits a scale word',
      'sBtlvEffect in main RAM',
    ])
  })
})

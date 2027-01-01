import { describe, expect, it } from 'vitest'

import { SCENERY_CALLS } from '../src/gen5/scenery-order'
import { sceneryNumbers, type SceneryInput } from './gen5-bw2-scenery'
import { SCENERY_INPUT } from './gen5-bw2-scenery.fixtures'

const swap = (role: keyof SceneryInput, from: string, to: string): SceneryInput => {
  if (!SCENERY_INPUT[role].includes(from)) throw new Error(`the fixture's ${role} lacks ${from}`)
  return { ...SCENERY_INPUT, [role]: SCENERY_INPUT[role].replace(from, to) }
}

// Every address, offset, size and value here is invented (gen5-bw2-scenery.fixtures.ts).

// Scene: the player picks another scenery, and the page puts our routine into the client in place
// of its command, with every place and function that the routine needs (#273).
describe('sceneryNumbers', () => {
  it("finds the client's command, its step and the client's own step", () => {
    expect(sceneryNumbers(SCENERY_INPUT).layouts.BtlClient).toEqual({
      size: 0x6c,
      align: 4,
      fields: {
        mainSeq: { offset: 0x5a, size: 1 },
        cmdSeq: { offset: 0x60, size: 4 },
        cmdProc: { offset: 0x64, size: 4 },
      },
    })
  })

  it('finds the backdrop, the ground, their textures and the row of the table', () => {
    const { effect, layouts } = sceneryNumbers(SCENERY_INPUT)
    expect(effect.address).toBe(0x0221d0e4)
    expect(layouts.BtlvEffect.fields).toEqual({
      idleEffectTimer: { offset: 0x00, size: 4 },
      heapId: { offset: 0x10, size: 2 },
      field: { offset: 0x18, size: 4 },
      stage: { offset: 0x28, size: 4 },
      camera: { offset: 0x30, size: 4 },
      mcss: { offset: 0x34, size: 4 },
    })
    expect(layouts.BtlvStage.fields).toEqual({ models: { offset: 4, size: 12 } })
    expect(layouts.BtlvField.fields).toEqual({ res: { offset: 8, size: 4 } })
    expect(layouts.BtlvEffectBgData).toEqual({
      size: 0x0e,
      align: 1,
      fields: {
        stageIds: { offset: 0, size: 6 },
        seasonal: { offset: 6, size: 1 },
        fieldIds: { offset: 7, size: 6 },
        light: { offset: 13, size: 1 },
      },
    })
    expect(layouts.BtlvEffectLightColors.fields.colors).toEqual({ offset: 4, size: 6 })
  })

  // Scene: for a picture of a place the routine stops the draw of the Pokémon, whose loop runs to
  // the count, puts the camera to its rest and leaves the scene's plane alone on the screen.
  it("finds the count of the Pokémon's sprites behind the effect work", () => {
    const { layouts } = sceneryNumbers(SCENERY_INPUT)
    expect(layouts.BtlvMcss.fields).toEqual({ mcssSys: { offset: 0x0c, size: 4 } })
    expect(layouts.BtlvCamera.fields).toEqual({ wait: { offset: 0x14, size: 4 } })
    expect(layouts.MCSSSystem.fields).toEqual({ count: { offset: 0x08, size: 4 } })
  })

  it('gives every function its call address, with the Thumb bit for Thumb code alone', () => {
    const { functions } = sceneryNumbers(SCENERY_INPUT)
    expect(Object.keys(functions).sort()).toEqual(Object.values(SCENERY_CALLS).sort())
    expect(functions.BtlvStage_Create).toEqual({ call: 0x021d1a21, thumb: true })
    expect(functions.GFL_ArcSysReadHeapNew).toEqual({ call: 0x02044c58, thumb: false })
    expect(functions.GFL_BGSysSetEnabledBGsA).toEqual({ call: 0x020416d1, thumb: true })
    expect(functions.BtlvCamera_SetPosTarget).toEqual({ call: 0x021d3a45, thumb: true })
  })

  it('reads the constants and both lights', () => {
    const { constants, lights } = sceneryNumbers(SCENERY_INPUT)
    expect(constants).toEqual({
      CLIENT_MAIN_SEQ_RUN_CMD: 6,
      BTLV_EFFECT_FADE_STAGE_FIELD: 5,
      BTLV_EFFECT_VANISH_STAGE: 8,
      BTLV_EFFECT_VANISH_FIELD: 7,
      HEAPID_TAIL_BIT: 0x4000,
      ARCID_BATTLE_BG_DATA: 12,
      GX_PLANEMASK_BG0: 0x20,
    })
    expect(lights).toEqual({
      unlit: { x: -0x1fe, y: 0x200, z: -7, color: 0xba9 },
      lit: { x: 0x200, y: -0x203, z: 5 },
    })
  })
})

// Scene: the trial's own layout put mainSeq four bytes too far. The write went into a neighbour,
// and the idle client never called the routine. The source names places of its own on the way, and
// a sum that misses one of them stops the generator before any run.
describe('sceneryNumbers on a struct that its source places otherwise', () => {
  it('stops by name at a comment with another offset than the sum of the members', () => {
    expect(() => sceneryNumbers(swap('effectC', '// 0x28', '// 0x2c'))).toThrow(
      'BtlvEffect.stage lies at another place than its source names',
    )
    expect(() => sceneryNumbers(swap('effectC', 'TCB *tasks[3]', 'TCB *tasks[4]'))).toThrow(
      'BtlvEffect.heapId lies at another place than its source names',
    )
    expect(() => sceneryNumbers(swap('fieldC', '// 0x08', '// 0x0c'))).toThrow('BtlvField.res')
    expect(() => sceneryNumbers(swap('stageC', '// 0x04', '// 0x08'))).toThrow('BtlvStage.models')
    expect(() => sceneryNumbers(swap('cameraC', '// 0x14', '// 0x18'))).toThrow('BtlvCamera.wait')
    expect(() => sceneryNumbers(swap('mcssC', '// 0x0c', '// 0x10'))).toThrow('BtlvMcss.mcssSys')
    expect(() => sceneryNumbers(swap('effectC', '// 0x34', '// 0x38'))).toThrow('BtlvEffect.mcss')
  })

  it("stops by name at a client's member that its own name places elsewhere", () => {
    expect(() => sceneryNumbers(swap('mathH', 'steps[5]', 'steps[6]'))).toThrow(
      'BtlClient.unk59 lies at another place than its source names',
    )
    expect(() => sceneryNumbers(swap('clientC', 'u16 hintMsgId;', 'u32 hintMsgId[2];'))).toThrow(
      'BtlClient.padding68 lies at another place than its source names',
    )
  })

  // Scene: mcss.c names no place of MCSSSystem's, so the draw's own loop vouches for the count.
  it('stops by name where the draw of the sprites runs to another member than the count', () => {
    const other = swap('spriteC', 'i < system->count', 'i < system->arcId')
    expect(() => sceneryNumbers(other)).toThrow("MCSSSys_Draw's loop runs to no MCSSSystem.count")
  })

  it('stops by name where the source names no place at or behind a member read', () => {
    expect(() => sceneryNumbers(swap('clientC', 'padding68[2]', 'spare[2]'))).toThrow(
      "BtlClient's source names no place at or behind cmdProc",
    )
    expect(() => sceneryNumbers(swap('fieldC', '// 0x08', ''))).toThrow(
      "BtlvField's source names no place at or behind res",
    )
  })
})

describe('sceneryNumbers on a source of another shape', () => {
  it('throws by name on a member, a function and a constant it lacks', () => {
    expect(() => sceneryNumbers(swap('clientC', 'cmdProc;', 'proc;'))).toThrow(
      'BtlClient lacks cmdProc',
    )
    expect(() => sceneryNumbers(swap('effectSymbols', 'BtlvField_Delete', 'Kite'))).toThrow(
      'BtlvField_Delete',
    )
    expect(() => sceneryNumbers(swap('arcH', '12', 'KITES'))).toThrow('ARCID_BATTLE_BG_DATA')
  })

  it('throws on a function outside main RAM', () => {
    expect(() => sceneryNumbers(swap('arm9Symbols', '0x02031a40', '0x01ff8000'))).toThrow(
      'GFL_HeapFree lies outside main RAM',
    )
  })

  // Scene: the routine reads these as one byte and writes mainSeq as one.
  it('throws on a wider member where the routine takes a byte', () => {
    const wide = swap('clientC', 'u8 mainSeq;', 'u16 mainSeq;')
    expect(() => sceneryNumbers(wide)).toThrow('BtlClient.mainSeq is no byte')
  })

  it('throws on a light it cannot hand over in two words, or whose colour is another', () => {
    const turned = 'GXRgb color;\n    VecFx16 direction;'
    expect(() =>
      sceneryNumbers(swap('g3dH', 'VecFx16 direction;\n    GXRgb color;', turned)),
    ).toThrow('Light is no direction and colour in four halfwords')
    expect(() => sceneryNumbers(swap('effectC', 'colors.colors[0]', 'colors.colors[1]'))).toThrow(
      "a lit row's light takes another colour than the zone's first",
    )
    expect(() => sceneryNumbers(swap('g3dSystemC', 'GX_RGB(9, 10, 11)', 'WHITE'))).toThrow(
      'DEFAULT_GX_LIGHT is no direction with a GX_RGB',
    )
  })
})

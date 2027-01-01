// The invented numbers of the change of the scenery (#273) for the specs of its steps: pokebw2's
// names with addresses, offsets, sizes, constants and lights of their own, the members of each
// struct in an order of their own. scripts/gen5-fixtures-real.test.ts holds that no number here
// equals the generated one under the same name, and scripts/gen5-derived-real.test.ts holds the
// same of the steps' writes.
import type { SceneryNumbers } from './bw2-scenery-numbers.ts'
import { SCENERY_CALLS } from './scenery-order.ts'

/** Each function at an address of its own, Thumb code by turns. */
const functions = Object.fromEntries(
  Object.values(SCENERY_CALLS).map((name, i) => [
    name,
    { call: 0x02151200 + i * 0x340 + (i % 2), thumb: i % 2 === 1 },
  ]),
)

export const SCENERY: SceneryNumbers = {
  functions,
  effect: { name: 'sBtlvEffect', kind: 'bss', address: 0x0221e60c, module: 'ov168' },
  layouts: {
    BtlClient: {
      size: 0x188,
      align: 4,
      fields: {
        mainSeq: { offset: 0x61, size: 1 },
        cmdSeq: { offset: 0x9c, size: 4 },
        cmdProc: { offset: 0xa8, size: 4 },
      },
    },
    BtlvEffect: {
      size: 0x94,
      align: 4,
      fields: {
        field: { offset: 0x14, size: 4 },
        idleEffectTimer: { offset: 0x38, size: 4 },
        heapId: { offset: 0x42, size: 2 },
        mcss: { offset: 0x58, size: 4 },
        stage: { offset: 0x70, size: 4 },
        camera: { offset: 0x84, size: 4 },
      },
    },
    BtlvEffectBgData: {
      size: 0x1a,
      align: 1,
      fields: {
        stageIds: { offset: 1, size: 9 },
        light: { offset: 11, size: 1 },
        fieldIds: { offset: 12, size: 9 },
        seasonal: { offset: 25, size: 1 },
      },
    },
    BtlvEffectLightColors: { size: 10, align: 2, fields: { colors: { offset: 4, size: 6 } } },
    BtlvMcss: { size: 0x20, align: 4, fields: { mcssSys: { offset: 0x1c, size: 4 } } },
    BtlvCamera: { size: 0x38, align: 4, fields: { wait: { offset: 0x34, size: 4 } } },
    MCSSSystem: { size: 0x28, align: 4, fields: { count: { offset: 0x24, size: 4 } } },
    BtlvStage: { size: 0x18, align: 4, fields: { models: { offset: 0x10, size: 8 } } },
    BtlvField: { size: 0x24, align: 4, fields: { res: { offset: 0x20, size: 4 } } },
  },
  constants: {
    CLIENT_MAIN_SEQ_RUN_CMD: 7,
    BTLV_EFFECT_FADE_STAGE_FIELD: 9,
    BTLV_EFFECT_VANISH_STAGE: 12,
    BTLV_EFFECT_VANISH_FIELD: 15,
    HEAPID_TAIL_BIT: 0x2000,
    ARCID_BATTLE_BG_DATA: 33,
    GX_PLANEMASK_BG0: 0x40,
  },
  lights: {
    unlit: { x: -0x12, y: 0x34, z: -0x56, color: 0x789 },
    lit: { x: 0x21, y: -0x43, z: 0x65 },
  },
}

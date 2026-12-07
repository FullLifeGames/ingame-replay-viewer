// The invented stage of the disc's hide (#182): pokebw2's names with an address, offsets, sizes and
// a value of their own, SRTMatrix's members in an order of its own and in a two-byte fx32.
// scripts/gen5-fixtures-real.test.ts holds that no number here equals the generated one under the
// same name.
import type { StageNumbers } from './bw2-stage-numbers.ts'

export const STAGE: StageNumbers = {
  effect: { name: 'sBtlvEffect', kind: 'bss', address: 0x0221e5f0, module: 'ov168' },
  layouts: {
    BtlvEffect: {
      size: 0x2c,
      align: 4,
      fields: { stage: { offset: 0x28, size: 4 } },
      upTo: 'stage',
    },
    BtlvStage: {
      size: 0x54,
      align: 4,
      fields: { srt: { offset: 0x18, size: 0x3c } },
      upTo: 'srt',
    },
    SRTMatrix: {
      size: 0x1e,
      align: 2,
      fields: {
        rotation: { offset: 0x00, size: 0x12 },
        scale: { offset: 0x12, size: 6 },
        'scale.x': { offset: 0x12, size: 2 },
        'scale.y': { offset: 0x14, size: 2 },
        'scale.z': { offset: 0x16, size: 2 },
        translation: { offset: 0x18, size: 6 },
      },
    },
  },
  constants: { FX32_ONE: 0x80 },
}

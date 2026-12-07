// The invented C texts and symbol list that the stage reader's spec hands to it (#182). They carry
// pokebw2's names, as the reader finds each place by name, with members in an order and widths of
// their own (a two-byte fx32, the scale first in SRTMatrix), invented addresses, offsets, sizes
// and values, and comments that give the invented offsets, so the relations hold on them.
// scripts/gen5-fixtures-real.test.ts compares what the reader computes from them with the
// generated numbers.
import type { StageInput } from './gen5-bw2-stage.ts'

const lines = (...list: readonly string[]) => `${list.join('\n')}\n`

const EFFECT_SYMBOLS = lines(
  'sBtlvSpin kind:bss addr:0x0221c0a0',
  'sBtlvEffect kind:bss addr:0x0221d0c8',
  'BtlvEffect_Turn kind:function(thumb,size=0x2c) addr:0x0221a100',
)

const EFFECT_C = `// The battle effect work, 0x18 bytes
struct BtlvEffect {
    u8 spinCount;        // 0x00
    TCB *tasks[3];       // 0x04
    BtlvStage *stage;    // 0x10
    BtlvGauge *gauge;    // 0x14
};
`

const STAGE_C = `// The stage's work, 0x50 bytes
struct BtlvStage {
    u32 anmCount;        // 0x00
    G3DActor *actors[3]; // 0x04
    SRTMatrix srt[2];    // 0x10
    u32 hidden : 2;      // 0x4c
};
`

const G3D_H = `typedef struct {
    VecFx32 scale;
    MtxFx33 rotation;
    VecFx32 translation;
} SRTMatrix;
`

const FX_H = `typedef s16 fx32;

#define FX32_SHIFT 8
#define FX32_ONE ((fx32)0x00000100L)

typedef struct {
    fx32 x;
    fx32 y;
    fx32 z;
} VecFx32;

typedef struct {
    fx32 m[3][3];
} MtxFx33;
`

/** Every source the stage reader reads, by role. */
export const STAGE_INPUT: StageInput = {
  effectSymbols: EFFECT_SYMBOLS,
  effectC: EFFECT_C,
  stageC: STAGE_C,
  g3dH: G3D_H,
  fxH: FX_H,
}

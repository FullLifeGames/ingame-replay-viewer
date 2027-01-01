import { describe, expect, it } from 'vitest'

import { SCENERY } from '../src/gen5/scenery.fixtures.ts'
import type { ReadRam } from '../src/gen5/ram-check.ts'
import { viewReading, type ViewInput } from './gen5-scenery-view.ts'

// Invented sources and memory: pokebw2's names, with members in an order of their own.
const INPUT: ViewInput = {
  cameraC: `struct BtlvCamera {
    u32 kites[2];
    VecFx32 target;
    G3DCamera *camera;
    VecFx32 pos;
    BtlvEffToolMove shake;
};
`,
  planesC: `static struct {
    u32 lamps;
    u32 sub;
    u32 main;
} sEnabledPlanes;
`,
  fxH: 'typedef s32 fx32;\ntypedef struct {\n    fx32 x;\n    fx32 y;\n    fx32 z;\n} VecFx32;\n',
  arm9Symbols: 'sEnabledPlanes kind:bss addr:0x02130f00\n',
}

const [EFFECT, MCSS, SPRITES, CAMERA] = [0x02260000, 0x02261000, 0x02262000, 0x02263000]
const WORDS = new Map([
  [SCENERY.effect.address, EFFECT],
  [EFFECT + 0x58, MCSS],
  [MCSS + 0x1c, SPRITES],
  [EFFECT + 0x84, CAMERA],
])
const read: ReadRam = (address: number) => WORDS.get(address) ?? 0
const hex = (address: number, size: number) => `${address.toString(16)}+${String(size)}`

// Scene: the run reads what a pose takes away before it and after it (#273).
describe('viewReading', () => {
  it("reads the camera's position and target, the planes and the count of the sprites", () => {
    expect(viewReading(SCENERY, INPUT, { read, hex })).toEqual({
      'camera pos': '2263018+12',
      'camera target': '2263008+12',
      planes: '2130f08+4',
      sprites: '2262024+4',
    })
  })

  it('throws by name on a source that lacks the planes', () => {
    const input = { ...INPUT, planesC: 'static struct {\n    u32 sub;\n} sEnabledPlanes;\n' }
    expect(() => viewReading(SCENERY, input, { read, hex })).toThrow('sEnabledPlanes lacks main')
  })
})

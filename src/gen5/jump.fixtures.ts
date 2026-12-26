// The invented numbers of the game's skip (#223) for the specs of the jump's steps: pokebw2's names
// with addresses, offsets, sizes and bits of their own, the members of each struct in an order of
// their own. scripts/gen5-fixtures-real.test.ts holds that no number here equals the generated one
// under the same name, and scripts/gen5-derived-real.test.ts holds the same of the steps' writes
// and checks.
import type { SkipNumbers } from './bw2-skip-numbers.ts'

export const SKIP: SkipNumbers = {
  procs: {
    normal: { call: 0x02187a35, thumb: true },
    skip: { call: 0x02189c5d, thumb: true },
  },
  effect: { name: 'sBtlvEffect', kind: 'bss', address: 0x0221c4a8, module: 'ov168' },
  layouts: {
    BtlMainModule: {
      size: 0x68,
      align: 4,
      fields: { clients: { offset: 0x4c, size: 12 } },
      upTo: 'clients',
    },
    BtlClient: {
      size: 0x9c,
      align: 4,
      fields: {
        mainModule: { offset: 0x0c, size: 8 },
        'recPlayer.skipCount': { offset: 0x5a, size: 4 },
        'recPlayer.skipTarget': { offset: 0x66, size: 4 },
        procAction: { offset: 0x74, size: 4 },
        mainProc: { offset: 0x84, size: 8 },
      },
      upTo: 'mainProc',
    },
    BtlvEffect: {
      size: 0x2c,
      align: 4,
      fields: { muteSE: { offset: 0x1c, size: 2, bit: 6, bits: 1 } },
      upTo: 'muteSE',
    },
  },
}

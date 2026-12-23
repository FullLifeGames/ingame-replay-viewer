// The invented numbers of the moment's party refs (scripts/gen5-moment-party.ts) and HP refs
// (scripts/gen5-moment-hp.ts): offsets in BattleMonCore, under pokebw2's names, with sizes and
// offsets of their own. scripts/gen5-fixtures-real.test.ts holds that no number here equals the
// generated one under the same name.
import type { BattleNumbers } from '../src/gen5/bw2-numbers.ts'

/** The mon ID's invented offset in BattleMonCore. */
export const MON_ID_AT = 0x31
/** The HP's and the maximum's invented offsets. */
export const HP_AT = 0x2b
export const MAX_HP_AT = 0x37

export const PARTY_NUMBERS = {
  battle: {
    monCore: {
      size: 0x40,
      fields: {
        monId: { offset: MON_ID_AT, size: 1 },
        hp: { offset: HP_AT, size: 6 },
        maxHP: { offset: MAX_HP_AT, size: 6 },
      },
    },
  },
} as unknown as { battle: BattleNumbers }

// An invented action and the numbers around it for the specs of the player's menus (#175): every
// layout and value is made up for them, the adapter is adapter.fixtures.ts', and the player's
// client stands at the second position. scripts/gen5-fixtures-real.test.ts holds that no number
// here equals the generated one under the same name.
import { ADAPTER_NUMBERS } from './adapter.fixtures.ts'
import type { ActionNumbers } from './bw2-action-numbers.ts'
import type { SingleBattle } from './bw2-numbers.ts'

const SINGLE: SingleBattle = {
  clientCount: 3,
  posClientIds: [1, 2, 0],
  clients: { player: 2, opponent: 0 },
}

const ACTION: ActionNumbers = {
  layouts: {
    bits: {
      size: 8,
      align: 4,
      fields: {
        move: { offset: 4, size: 4, bit: 0, bits: 10 },
        action: { offset: 4, size: 4, bit: 10, bits: 5 },
        target: { offset: 4, size: 4, bit: 15, bits: 4 },
      },
    },
    change: {
      size: 8,
      align: 4,
      fields: {
        slot: { offset: 4, size: 4, bit: 0, bits: 6 },
        action: { offset: 4, size: 4, bit: 10, bits: 5 },
        pos: { offset: 4, size: 4, bit: 15, bits: 2 },
      },
    },
  },
  kinds: { BATTLE_ACTION_CHANGE: 5, BATTLE_ACTION_NULL: 6, BATTLE_ACTION_FIGHT: 11 },
  cmdLimitTime: { before: 24, size: 4 },
}

export const MENU_NUMBERS = {
  ...ADAPTER_NUMBERS,
  adapterCommands: {
    ...ADAPTER_NUMBERS.adapterCommands,
    BTL_ACMD_SELECT_CHANGE_FAINTED: 9,
    BTL_ACMD_SELECT_CHANGE_MID_TURN: 13,
  },
  battle: { single: SINGLE },
  action: ACTION,
}

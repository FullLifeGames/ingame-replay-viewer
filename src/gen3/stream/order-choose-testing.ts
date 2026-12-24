// The order cases of CHOOSE, rule 8 (#191, #231), beside those of order-testing.ts: each one a TEST in
// replay_refuse_order.c with the same ops.
import { faint, intro, type OrderCase, refusal } from './order-builders'
import { CHOOSE_REVIVE, CHOOSE_SWITCH, CHOOSE_TURN, DOUBLE_LEADS, LEADS } from './testing'

/** The end of rule 8's refusals. */
const NONE_OUT = 'where no Pokémon is out at the near left'

export const CHOOSE_CASES: readonly OrderCase[] = [
  {
    name: 'a CHOOSE before any SEND_OUT is refused',
    instructions: [intro, CHOOSE_TURN],
    refused: refusal(2, 'CHOOSE', `opens the action menu ${NONE_OUT}`),
  },
  {
    name: 'a turn CHOOSE after the near battler fainted is refused',
    instructions: [...LEADS, faint('near'), CHOOSE_TURN],
    refused: refusal(5, 'CHOOSE', `opens the action menu ${NONE_OUT}`),
  },
  {
    name: 'a switch CHOOSE after the near battler fainted passes',
    instructions: [...LEADS, faint('near'), CHOOSE_SWITCH],
  },
  {
    name: 'a switch CHOOSE before any SEND_OUT is refused',
    instructions: [intro, CHOOSE_SWITCH],
    refused: refusal(2, 'CHOOSE', `opens the party list ${NONE_OUT}`),
  },
  {
    name: 'a switch CHOOSE with the near battler still out passes',
    instructions: [...LEADS, CHOOSE_SWITCH],
  },
  {
    name: 'a revive CHOOSE with the near battler still out passes',
    instructions: [...LEADS, CHOOSE_REVIVE],
  },
  {
    name: 'a revive CHOOSE after the near battler fainted is refused',
    instructions: [...LEADS, faint('near'), CHOOSE_REVIVE],
    refused: refusal(5, 'CHOOSE', `opens the revival's list ${NONE_OUT}`),
  },
  {
    name: 'a revive CHOOSE before any SEND_OUT is refused',
    instructions: [intro, CHOOSE_REVIVE],
    refused: refusal(2, 'CHOOSE', `opens the revival's list ${NONE_OUT}`),
  },
  {
    name: 'a CHOOSE in a double is refused',
    double: true,
    instructions: [...DOUBLE_LEADS, CHOOSE_TURN],
    refused: refusal(6, 'CHOOSE', 'stands in a double, and a menu opens in a single alone'),
  },
]

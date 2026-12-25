// The order cases of CHOOSE, rule 8 (#191, #231, #251), beside those of order-testing.ts: each one a TEST in
// replay_refuse_order.c with the same ops.
import { faint, intro, type OrderCase, refusal } from './order-builders'
import type { Instruction } from './instructions'
import {
  CHOOSE_REVIVE,
  CHOOSE_RIGHT,
  CHOOSE_SWITCH,
  CHOOSE_TURN,
  DOUBLE_LEADS,
  LEADS,
} from './testing'

type Choose = Extract<Instruction, { op: 'choose' }>

const atRight = (choose: Instruction): Instruction => ({
  ...(choose as Choose),
  position: 'nearRight',
})
const CHOOSE_SWITCH_RIGHT = atRight(CHOOSE_SWITCH)
const CHOOSE_REVIVE_RIGHT = atRight(CHOOSE_REVIVE)

/** The end of rule 8's refusals. */
const NONE_OUT = 'where no Pokémon is out at the near left'
const NONE_OUT_RIGHT = 'where no Pokémon is out at the near right'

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
    name: 'a CHOOSE for each near battler of a double passes',
    double: true,
    instructions: [...DOUBLE_LEADS, CHOOSE_TURN, CHOOSE_RIGHT],
  },
  {
    name: 'a turn CHOOSE where the near right battler fainted is refused',
    double: true,
    instructions: [...DOUBLE_LEADS, faint('nearRight'), CHOOSE_RIGHT],
    refused: refusal(7, 'CHOOSE', `opens the action menu ${NONE_OUT_RIGHT}`),
  },
  {
    name: 'a turn CHOOSE for the right battler after the left one fainted passes',
    double: true,
    instructions: [...DOUBLE_LEADS, faint('near'), CHOOSE_RIGHT],
  },
  {
    name: 'a switch CHOOSE for each near battler after both fainted passes',
    double: true,
    instructions: [
      ...DOUBLE_LEADS,
      faint('near'),
      faint('nearRight'),
      CHOOSE_SWITCH,
      CHOOSE_SWITCH_RIGHT,
    ],
  },
  {
    name: 'a revive CHOOSE where the near right battler fainted is refused',
    double: true,
    instructions: [...DOUBLE_LEADS, faint('nearRight'), CHOOSE_REVIVE_RIGHT],
    refused: refusal(7, 'CHOOSE', `opens the revival's list ${NONE_OUT_RIGHT}`),
  },
  {
    name: 'a CHOOSE before the SEND_OUTs of a double is refused',
    double: true,
    instructions: [intro, CHOOSE_RIGHT],
    refused: refusal(2, 'CHOOSE', `opens the action menu ${NONE_OUT_RIGHT}`),
  },
]

// The order cases of TOGETHER (rule 5), of the free ops (rules 6 and 7) and of PART_END (rule 12),
// which order-testing.ts lists with the others.
import {
  faint,
  hit,
  hp,
  maxHp,
  move,
  named,
  type OrderCase,
  partEnd,
  printWait,
  refusal,
  switchIn,
  together,
} from './order-builders'
import { DOUBLE_LEADS, LEADS } from './testing'

export const TOGETHER_AND_FREE_CASES: readonly OrderCase[] = [
  {
    name: 'a TOGETHER of one HIT is refused',
    instructions: [...LEADS, together(1), hit('far')],
    refused: refusal(4, 'TOGETHER', 'groups 1 instruction, not two or more'),
  },
  {
    name: 'a TOGETHER of MOVEs is refused',
    instructions: [...LEADS, together(2), move('near', 'far'), move('far', 'near')],
    refused: refusal(4, 'TOGETHER', 'holds MOVE, not HITs alone or HPs alone'),
  },
  {
    name: 'a TOGETHER of a HIT and an HP is refused',
    instructions: [...LEADS, together(2), hit('near'), hp('far')],
    refused: refusal(4, 'TOGETHER', 'holds HIT and HP, not HITs alone or HPs alone'),
  },
  {
    name: 'a TOGETHER past the end is refused',
    instructions: [...LEADS, together(3), hit('near'), hit('far')],
    refused: refusal(4, 'TOGETHER', 'holds HIT and END, not HITs alone or HPs alone'),
  },
  {
    name: 'a TOGETHER of one position twice is refused',
    instructions: [...LEADS, together(2), hp('far'), hp('far')],
    refused: named(4, 'TOGETHER', 'far left', 'which it has named before'),
  },
  {
    name: 'a TOGETHER of HITs and one of HPs pass',
    double: true,
    instructions: [
      ...DOUBLE_LEADS,
      together(2),
      hit('farRight'),
      hit('far'),
      together(3),
      hp('far'),
      hp('nearRight'),
      hp('farRight'),
    ],
  },
  {
    name: 'a WEATHER with no INTRO passes',
    instructions: [{ op: 'weather', weather: 'rain' }],
  },
  {
    name: 'TURN and PRINT with no INTRO pass',
    instructions: [
      { op: 'turn', number: 1 },
      { op: 'print', text: 'Hi' },
    ],
  },
  {
    name: 'a MAX_HP with no INTRO passes',
    instructions: [maxHp('far')],
  },
  {
    name: 'a MAX_HP between a FAINT and the SWITCH_IN passes',
    instructions: [...LEADS, faint('far'), maxHp('far'), switchIn('far')],
  },
  {
    name: 'a TOGETHER of a MAX_HP and an HP is refused',
    instructions: [...LEADS, together(2), maxHp('far'), hp('far')],
    refused: refusal(4, 'TOGETHER', 'holds MAX_HP and HP, not HITs alone or HPs alone'),
  },
  {
    name: 'a PRINT_WAIT before its PRINT passes with no INTRO',
    instructions: [printWait, { op: 'print', text: 'Hi' }],
  },
  {
    name: 'a PRINT_WAIT before a MOVE is refused',
    instructions: [...LEADS, printWait, move('near', 'far')],
    refused: refusal(4, 'PRINT_WAIT', 'stands before MOVE, not before a PRINT'),
  },
  {
    name: 'a PRINT_WAIT before END is refused',
    instructions: [printWait],
    refused: refusal(1, 'PRINT_WAIT', 'stands before END, not before a PRINT'),
  },
  {
    name: 'a PART_END in a replay is refused',
    instructions: [...LEADS, partEnd],
    refused: refusal(4, 'PART_END', 'stands in a replay, and PART_END is for a live stream alone'),
  },
  {
    name: 'a PRINT_WAIT before PART_END is refused',
    instructions: [printWait, partEnd],
    refused: refusal(1, 'PRINT_WAIT', 'stands before PART_END, not before a PRINT'),
  },
  {
    name: 'a TOGETHER that runs into PART_END is refused',
    instructions: [...LEADS, together(2), hit('near'), partEnd],
    refused: refusal(4, 'TOGETHER', 'holds HIT and PART_END, not HITs alone or HPs alone'),
  },
  {
    name: 'a DISGUISE before PART_END is refused',
    instructions: [
      ...LEADS,
      { op: 'withdraw', side: 'near' },
      { op: 'disguise', side: 'near', slot: 1 },
      partEnd,
    ],
    refused: refusal(
      5,
      'DISGUISE',
      'stands before PART_END, not before the SEND_OUT or SWITCH_IN of its position',
    ),
  },
]

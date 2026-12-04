// The cases of the order rules that order.test.ts and replay_refuse_order.c both hold.
import type { ANIM, BattlerPosition } from './format'
import type { Instruction } from './instructions'
import { DOUBLE_LEADS, LEADS } from './testing'

export function anim(side: BattlerPosition, name: keyof typeof ANIM): Instruction {
  return { op: 'anim', side, anim: name }
}

/** The END that closes an order case. */
export const END: Instruction = { op: 'end', outcome: 'tie' }
const intro: Instruction = { op: 'intro' }
const sendOut = (side: BattlerPosition, slot = 0): Instruction => ({
  op: 'sendOut',
  side,
  slot,
  hp: 100,
  status: 'none',
})
const switchIn = (side: BattlerPosition): Instruction => ({
  op: 'switchIn',
  side,
  slot: 1,
  hp: 100,
  status: 'none',
})
const move = (user: BattlerPosition, target: BattlerPosition): Instruction => ({
  op: 'move',
  user,
  target,
  move: 1,
  animTurn: 0,
})
const faint = (side: BattlerPosition): Instruction => ({ op: 'faint', side })
const hit = (side: BattlerPosition): Instruction => ({ op: 'hit', side, effectiveness: 'normal' })
const hp = (side: BattlerPosition): Instruction => ({ op: 'hp', side, hp: 50 })
const together = (count: number): Instruction => ({ op: 'together', count })
const formChange = (side: BattlerPosition): Instruction => ({
  op: 'formChange',
  side,
  species: 1051,
})
const showMon = (side: BattlerPosition): Instruction => ({ op: 'showMon', side })
const tera = (side: BattlerPosition): Instruction => ({ op: 'tera', side, teraType: 19 })
const megaEvolve = (side: BattlerPosition): Instruction => ({
  op: 'megaEvolve',
  side,
  species: 906,
})
const zPower = (side: BattlerPosition): Instruction => ({ op: 'zPower', side })
const dynamax = (side: BattlerPosition): Instruction => ({ op: 'dynamax', side })
const dynamaxEnd = (side: BattlerPosition): Instruction => ({ op: 'dynamaxEnd', side })

export interface OrderCase {
  /** The name of its TEST in replay_refuse_order.c, after "Replay: order: ". */
  readonly name: string
  /** The instructions before END. */
  readonly instructions: readonly Instruction[]
  /** Whether the stream is a double's, as `ReplayStream_Double` makes the TEST's. */
  readonly double?: true
  /** The message of the refusal; a case without one passes. */
  readonly refused?: RegExp
}

// The order cases both sides hold: each one a TEST in replay_refuse_order.c with the same ops.
export const ORDER_CASES: readonly OrderCase[] = [
  {
    name: 'a MOVE before any SEND_OUT is refused',
    instructions: [intro, move('near', 'far')],
    refused: /^move at 1 names near, which has no battler out$/,
  },
  {
    name: 'a SEND_OUT before INTRO is refused',
    instructions: [sendOut('near')],
    refused: /^sendOut at 0 comes before INTRO$/,
  },
  {
    name: 'an INTRO after the first instruction is refused',
    instructions: [{ op: 'turn', number: 1 }, intro],
    refused: /^intro at 1 is not the first instruction$/,
  },
  {
    name: 'a second INTRO is refused',
    instructions: [intro, intro],
    refused: /^intro at 1 is not the first instruction$/,
  },
  {
    name: 'a second SEND_OUT of the near side is refused',
    instructions: [...LEADS, sendOut('near', 1)],
    refused: /^sendOut at 3 names near, which has had a battler out$/,
  },
  {
    name: 'a SWITCH_IN while the battler is out is refused',
    instructions: [...LEADS, switchIn('near')],
    refused: /^switchIn at 3 names near, whose battler is still out$/,
  },
  {
    name: 'a SWITCH_IN of a side never sent out is refused',
    instructions: [intro, sendOut('near'), switchIn('far')],
    refused: /^switchIn at 2 names far, which has had no battler out$/,
  },
  {
    name: 'HP of a side whose battler fainted is refused',
    instructions: [...LEADS, faint('far'), { op: 'hp', side: 'far', hp: 0 }],
    refused: /^hp at 4 names far, which has no battler out$/,
  },
  {
    name: 'a FAINT twice is refused',
    instructions: [...LEADS, faint('far'), faint('far')],
    refused: /^faint at 4 names far, which has no battler out$/,
  },
  {
    name: 'a MOVE at a fainted target is refused',
    instructions: [...LEADS, faint('far'), move('near', 'far')],
    refused: /^move at 4 names far, which has no battler out$/,
  },
  {
    name: 'a status ANIM after a WITHDRAW is refused',
    instructions: [...LEADS, { op: 'withdraw', side: 'near' }, anim('near', 'statusPsn')],
    refused: /^anim at 4 names near, which has no battler out$/,
  },
  {
    name: 'a FORM_CHANGE after a WITHDRAW is refused',
    instructions: [...LEADS, { op: 'withdraw', side: 'far' }, formChange('far')],
    refused: /^formChange at 4 names far, which has no battler out$/,
  },
  {
    name: 'a SHOW_MON after a WITHDRAW is refused',
    instructions: [...LEADS, { op: 'withdraw', side: 'near' }, showMon('near')],
    refused: /^showMon at 4 names near, which has no battler out$/,
  },
  {
    name: 'a TERA before any SEND_OUT is refused',
    instructions: [intro, tera('near')],
    refused: /^tera at 1 names near, which has no battler out$/,
  },
  {
    name: 'a TERA on a fainted side is refused',
    instructions: [...LEADS, faint('far'), tera('far')],
    refused: /^tera at 4 names far, which has no battler out$/,
  },
  {
    name: 'a MEGA_EVOLVE before any SEND_OUT is refused',
    instructions: [intro, megaEvolve('near')],
    refused: /^megaEvolve at 1 names near, which has no battler out$/,
  },
  {
    name: 'a MEGA_EVOLVE on a fainted side is refused',
    instructions: [...LEADS, faint('far'), megaEvolve('far')],
    refused: /^megaEvolve at 4 names far, which has no battler out$/,
  },
  {
    name: 'a Z_POWER before any SEND_OUT is refused',
    instructions: [intro, zPower('near')],
    refused: /^zPower at 1 names near, which has no battler out$/,
  },
  {
    name: 'a Z_POWER on a fainted side is refused',
    instructions: [...LEADS, faint('far'), zPower('far')],
    refused: /^zPower at 4 names far, which has no battler out$/,
  },
  {
    name: 'a DYNAMAX before any SEND_OUT is refused',
    instructions: [intro, dynamax('near')],
    refused: /^dynamax at 1 names near, which has no battler out$/,
  },
  {
    name: 'a DYNAMAX_END on a fainted side is refused',
    instructions: [...LEADS, faint('far'), dynamaxEnd('far')],
    refused: /^dynamaxEnd at 4 names far, which has no battler out$/,
  },
  {
    name: 'a double KO in sand, the sand upkeep and both switch-ins pass',
    instructions: [
      ...LEADS,
      { op: 'weather', weather: 'sand' },
      move('near', 'far'),
      faint('far'),
      faint('near'),
      anim('near', 'sandstormContinues'),
      switchIn('near'),
      switchIn('far'),
    ],
  },
  {
    name: 'a WITHDRAW, then a SWITCH_IN and a MOVE pass',
    instructions: [
      ...LEADS,
      { op: 'withdraw', side: 'near' },
      switchIn('near'),
      move('near', 'far'),
    ],
  },
  {
    name: 'a FORM_CHANGE of a battler on the field passes',
    instructions: [...LEADS, formChange('near'), formChange('far')],
  },
  {
    name: 'a SHOW_MON of a battler on the field passes',
    instructions: [...LEADS, showMon('near'), showMon('far')],
  },
  {
    name: 'a STATUS and an ITEM of a benched slot pass',
    instructions: [
      ...LEADS,
      { op: 'status', side: 'far', slot: 1, status: 'slp' },
      { op: 'item', side: 'far', slot: 1, item: 1 },
    ],
  },
  {
    name: 'a SEND_OUT at the left before the right one is refused',
    double: true,
    instructions: [intro, sendOut('far')],
    refused: /^sendOut at 1 names far, whose partner has had no SEND_OUT$/,
  },
  {
    name: 'a MOVE by a right mon whose partner has not been sent out is refused',
    double: true,
    instructions: [intro, sendOut('nearRight', 1), move('nearRight', 'nearRight')],
    refused: /^move at 2 names nearRight, which has no battler out$/,
  },
  {
    name: 'HP of a right mon that fainted beside its partner is refused',
    double: true,
    instructions: [...DOUBLE_LEADS, faint('nearRight'), { op: 'hp', side: 'nearRight', hp: 0 }],
    refused: /^hp at 6 names nearRight, which has no battler out$/,
  },
  {
    name: 'a SWITCH_IN at the left while the right mon alone fainted is refused',
    double: true,
    instructions: [...DOUBLE_LEADS, faint('farRight'), switchIn('far')],
    refused: /^switchIn at 6 names far, whose battler is still out$/,
  },
  {
    name: 'a MOVE and a SWITCH_IN beside a mon that stays pass',
    double: true,
    instructions: [
      ...DOUBLE_LEADS,
      move('near', 'farRight'),
      faint('farRight'),
      move('nearRight', 'far'),
      switchIn('farRight'),
    ],
  },
  {
    name: 'a TOGETHER of one HIT is refused',
    instructions: [...LEADS, together(1), hit('far')],
    refused: /^together at 3 plays 1, not two or more$/,
  },
  {
    name: 'a TOGETHER of MOVEs is refused',
    instructions: [...LEADS, together(2), move('near', 'far'), move('far', 'near')],
    refused: /^together at 3 holds move, not HITs alone or HPs alone$/,
  },
  {
    name: 'a TOGETHER of a HIT and an HP is refused',
    instructions: [...LEADS, together(2), hit('near'), hp('far')],
    refused: /^together at 3 holds hit and hp, not HITs alone or HPs alone$/,
  },
  {
    name: 'a TOGETHER past the end is refused',
    instructions: [...LEADS, together(3), hit('near'), hit('far')],
    refused: /^together at 3 holds hit and end, not HITs alone or HPs alone$/,
  },
  {
    name: 'a TOGETHER of one position twice is refused',
    instructions: [...LEADS, together(2), hp('far'), hp('far')],
    refused: /^together at 3 names far, which it has named before$/,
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
]

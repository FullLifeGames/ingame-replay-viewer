// The cases of the order rules that order.test.ts and replay_refuse_order.c both hold.
import {
  anim,
  intro,
  sendOut,
  switchIn,
  move,
  faint,
  formChange,
  showMon,
  illusionOff,
  tera,
  megaEvolve,
  zPower,
  dynamax,
  dynamaxEnd,
  refusal,
  named,
  noneOut,
  type OrderCase,
} from './order-builders'
import { TOGETHER_AND_FREE_CASES } from './order-free-testing'
import { CHOOSE_SWITCH, CHOOSE_TURN, DOUBLE_LEADS, LEADS } from './testing'

// The order cases both sides hold: each one a TEST in replay_refuse_order.c with the same ops.
export const ORDER_CASES: readonly OrderCase[] = [
  {
    name: 'a MOVE before any SEND_OUT is refused',
    instructions: [intro, move('near', 'far')],
    refused: noneOut(2, 'MOVE', 'near left'),
  },
  {
    name: 'a SEND_OUT before INTRO is refused',
    instructions: [sendOut('near')],
    refused: refusal(1, 'SEND_OUT', 'comes before INTRO'),
  },
  {
    name: 'an INTRO after the first instruction is refused',
    instructions: [{ op: 'turn', number: 1 }, intro],
    refused: refusal(2, 'INTRO', 'is not the first instruction'),
  },
  {
    name: 'a second INTRO is refused',
    instructions: [intro, intro],
    refused: refusal(2, 'INTRO', 'is not the first instruction'),
  },
  {
    name: 'a second SEND_OUT of the near side is refused',
    instructions: [...LEADS, sendOut('near', 1)],
    refused: named(4, 'SEND_OUT', 'near left', 'where a Pokémon has been out before'),
  },
  {
    name: 'a SWITCH_IN while the battler is out is refused',
    instructions: [...LEADS, switchIn('near')],
    refused: named(4, 'SWITCH_IN', 'near left', 'where a Pokémon is still out'),
  },
  {
    name: 'a SWITCH_IN of a side never sent out is refused',
    instructions: [intro, sendOut('near'), switchIn('far')],
    refused: named(3, 'SWITCH_IN', 'far left', 'where no Pokémon has been out yet'),
  },
  {
    name: 'HP of a side whose battler fainted is refused',
    instructions: [...LEADS, faint('far'), { op: 'hp', side: 'far', hp: 0 }],
    refused: noneOut(5, 'HP', 'far left'),
  },
  {
    name: 'a FAINT twice is refused',
    instructions: [...LEADS, faint('far'), faint('far')],
    refused: noneOut(5, 'FAINT', 'far left'),
  },
  {
    name: 'a MOVE at a fainted target passes',
    instructions: [...LEADS, faint('far'), move('near', 'far')],
  },
  {
    name: 'a MOVE at a target withdrawn and not yet replaced passes',
    instructions: [...LEADS, { op: 'withdraw', side: 'far' }, move('near', 'far')],
  },
  {
    name: 'a MOVE by a fainted user is refused',
    instructions: [...LEADS, faint('near'), move('near', 'far')],
    refused: noneOut(5, 'MOVE', 'near left'),
  },
  {
    name: 'a status ANIM after a WITHDRAW is refused',
    instructions: [...LEADS, { op: 'withdraw', side: 'near' }, anim('near', 'statusPsn')],
    refused: noneOut(5, 'ANIM', 'near left'),
  },
  {
    name: 'a FORM_CHANGE after a WITHDRAW is refused',
    instructions: [...LEADS, { op: 'withdraw', side: 'far' }, formChange('far')],
    refused: noneOut(5, 'FORM_CHANGE', 'far left'),
  },
  {
    name: 'a SHOW_MON after a WITHDRAW is refused',
    instructions: [...LEADS, { op: 'withdraw', side: 'near' }, showMon('near')],
    refused: noneOut(5, 'SHOW_MON', 'near left'),
  },
  {
    name: 'an ILLUSION_OFF after a WITHDRAW is refused',
    instructions: [...LEADS, { op: 'withdraw', side: 'near' }, illusionOff('near')],
    refused: noneOut(5, 'ILLUSION_OFF', 'near left'),
  },
  {
    name: 'a TERA before any SEND_OUT is refused',
    instructions: [intro, tera('near')],
    refused: noneOut(2, 'TERA', 'near left'),
  },
  {
    name: 'a TERA on a fainted side is refused',
    instructions: [...LEADS, faint('far'), tera('far')],
    refused: noneOut(5, 'TERA', 'far left'),
  },
  {
    name: 'a MEGA_EVOLVE before any SEND_OUT is refused',
    instructions: [intro, megaEvolve('near')],
    refused: noneOut(2, 'MEGA_EVOLVE', 'near left'),
  },
  {
    name: 'a MEGA_EVOLVE on a fainted side is refused',
    instructions: [...LEADS, faint('far'), megaEvolve('far')],
    refused: noneOut(5, 'MEGA_EVOLVE', 'far left'),
  },
  {
    name: 'a Z_POWER before any SEND_OUT is refused',
    instructions: [intro, zPower('near')],
    refused: noneOut(2, 'Z_POWER', 'near left'),
  },
  {
    name: 'a Z_POWER on a fainted side is refused',
    instructions: [...LEADS, faint('far'), zPower('far')],
    refused: noneOut(5, 'Z_POWER', 'far left'),
  },
  {
    name: 'a DYNAMAX before any SEND_OUT is refused',
    instructions: [intro, dynamax('near')],
    refused: noneOut(2, 'DYNAMAX', 'near left'),
  },
  {
    name: 'a DYNAMAX_END on a fainted side is refused',
    instructions: [...LEADS, faint('far'), dynamaxEnd('far')],
    refused: noneOut(5, 'DYNAMAX_END', 'far left'),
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
    name: 'a double KO in strong winds, their upkeep and both switch-ins pass',
    instructions: [
      ...LEADS,
      { op: 'weather', weather: 'strongWinds' },
      move('near', 'far'),
      faint('far'),
      faint('near'),
      anim('near', 'strongWinds'),
      switchIn('near'),
      switchIn('far'),
    ],
  },
  {
    name: "a double KO in a terrain, the terrain's end and both switch-ins pass",
    instructions: [
      ...LEADS,
      { op: 'terrain', terrain: 'grassy' },
      move('near', 'far'),
      faint('far'),
      faint('near'),
      { op: 'terrain', terrain: 'none' },
      anim('near', 'restoreBg'),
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
    name: 'an ILLUSION_OFF of a battler on the field passes',
    instructions: [...LEADS, illusionOff('near'), illusionOff('far')],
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
    refused: named(2, 'SEND_OUT', 'far left', 'whose partner on the right has had no SEND_OUT yet'),
  },
  {
    name: 'a MOVE by a right mon whose partner has not been sent out is refused',
    double: true,
    instructions: [intro, sendOut('nearRight', 1), move('nearRight', 'nearRight')],
    refused: noneOut(3, 'MOVE', 'near right'),
  },
  {
    name: 'a MOVE at a target never sent out is refused',
    double: true,
    instructions: [intro, sendOut('nearRight', 1), sendOut('near'), move('near', 'farRight')],
    refused: named(4, 'MOVE', 'far right', 'where no Pokémon has been out yet'),
  },
  {
    name: 'HP of a right mon that fainted beside its partner is refused',
    double: true,
    instructions: [...DOUBLE_LEADS, faint('nearRight'), { op: 'hp', side: 'nearRight', hp: 0 }],
    refused: noneOut(7, 'HP', 'near right'),
  },
  {
    name: 'a SWITCH_IN at the left while the right mon alone fainted is refused',
    double: true,
    instructions: [...DOUBLE_LEADS, faint('farRight'), switchIn('far')],
    refused: named(7, 'SWITCH_IN', 'far left', 'where a Pokémon is still out'),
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
  // Rule 8 (#191): a menu for the near left battler, in a single alone.
  {
    name: 'a CHOOSE before any SEND_OUT is refused',
    instructions: [intro, CHOOSE_TURN],
    refused: refusal(2, 'CHOOSE', 'opens the action menu where no Pokémon is out at the near left'),
  },
  {
    name: 'a turn CHOOSE after the near battler fainted is refused',
    instructions: [...LEADS, faint('near'), CHOOSE_TURN],
    refused: refusal(5, 'CHOOSE', 'opens the action menu where no Pokémon is out at the near left'),
  },
  {
    name: 'a switch CHOOSE after the near battler fainted passes',
    instructions: [...LEADS, faint('near'), CHOOSE_SWITCH],
  },
  {
    name: 'a switch CHOOSE before any SEND_OUT is refused',
    instructions: [intro, CHOOSE_SWITCH],
    refused: refusal(2, 'CHOOSE', 'opens the party list where no Pokémon is out at the near left'),
  },
  {
    name: 'a switch CHOOSE with the near battler still out passes',
    instructions: [...LEADS, CHOOSE_SWITCH],
  },
  {
    name: 'a CHOOSE in a double is refused',
    double: true,
    instructions: [...DOUBLE_LEADS, CHOOSE_TURN],
    refused: refusal(6, 'CHOOSE', 'stands in a double, and a menu opens in a single alone'),
  },
  ...TOGETHER_AND_FREE_CASES,
]

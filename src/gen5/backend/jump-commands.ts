// What the catch-up of a jump to a turn (jump.ts, #223) does with each server command that the
// backend writes. The game's own skip (BattleClient_MainProcRecPlay, pokebw2's
// src/battle/btl_client.c) plays the catch-up: a command that changes what the client keeps stays,
// in its order, and a display that changes nothing falls away. A command with no row throws by
// name, so a new one of the backend gets its rule here. Pure, with no number of the game.

/** `keep`: the client keeps something by it. `leave out`: a display that leaves nothing behind.
 * `place`: a Pokémon's sprite comes, goes or changes, and jump-stays.ts keeps what the turn's start
 * shows. `box`: the HP box, which jump.ts brings up to date at the end. */
export type JumpRule = 'keep' | 'leave out' | 'place' | 'box'

const KEPT = [
  ...['SC_OP_SUBTRACT_HP', 'SC_OP_ADD_HP', 'SC_OP_ZERO_HP', 'SC_OP_RAISE_STAT_STAGE'],
  ...['SC_OP_LOWER_STAT_STAGE', 'SC_OP_SET_CONDITION', 'SC_OP_CURE_CONDITION'],
  ...['SC_OP_CURE_MOVE_CONDITION', 'SC_OP_CURE_MON_DEPENDENT_CONDITIONS'],
  ...['SC_OP_CONDITION_TURN_CHECK', 'SC_OP_SET_CONDITION_FLAG', 'SC_OP_CREATE_SUBSTITUTE'],
  ...['SC_OP_DELETE_SUBSTITUTE', 'SC_OP_SET_ITEM', 'SC_OP_CONSUME_ITEM', 'SC_OP_CHANGE_ABILITY'],
  ...['SC_OP_UPDATE_MOVE', 'SC_OP_UPDATE_USED_MOVE', 'SC_OP_SETUP_ILLUSION'],
  ...['SC_OP_CLEAR_FOR_SWITCH', 'SC_OP_SEND_IN', 'SC_OP_BATON_PASS', 'SC_OP_ADD_FIELD_EFFECT'],
  ...['SC_OP_ADD_FIELD_EFFECT_DEPEND_MON', 'SC_OP_REMOVE_FIELD_EFFECT'],
  // Both write what the client keeps before their display, and a skip returns there.
  ...['SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON', 'SC_CHANGE_ABILITY', 'SC_WEATHER_START'],
  // A skip waits for its line, so jump.ts writes the start of no weather in its place.
  'SC_WEATHER_END',
]
const PLACE = [
  ...['SC_FAINT', 'SC_RECALL', 'SC_SEND_OUT', 'SC_SWAP_POS', 'SC_ILLUSION_BREAK'],
  ...['SC_SUBSTITUTE_CREATE', 'SC_SUBSTITUTE_DELETE', 'SC_SET_MON_VISIBLE', 'SC_TRANSFORM'],
]
const BOX = [
  ...['SC_UPDATE_HP_GAUGE', 'SC_FAINT_HP_GAUGE', 'SC_DAMAGE_PLURAL', 'SC_CONFUSION_DAMAGE'],
  'SC_SET_GAUGE_STATUS',
]
const LEFT_OUT = [
  ...['SC_MSG_STD', 'SC_MSG_SET', 'SC_MSG_STD_SE', 'SC_MOVE_MSG', 'SC_RECALL_MSG'],
  ...['SC_HIDE_MSG_WINDOW', 'SC_MOVE_ANIM', 'SC_STAT_UP_EFFECT', 'SC_STAT_DOWN_EFFECT'],
  ...['SC_USE_HELD_ITEM', 'SC_EFFECT', 'SC_EFFECT_BY_POS', 'SC_EFFECT_BETWEEN_POS'],
  ...['SC_DAMAGE_EFFECT', 'SC_ABILITY_POPUP_IN', 'SC_ABILITY_POPUP_OUT'],
]

const rows = (names: readonly string[], rule: JumpRule) =>
  names.map((name) => [name, rule] as const)

/** The rule of each server command of the backend, by name. */
export const JUMP_RULES: ReadonlyMap<string, JumpRule> = new Map([
  ...rows(KEPT, 'keep'),
  ...rows(PLACE, 'place'),
  ...rows(BOX, 'box'),
  ...rows(LEFT_OUT, 'leave out'),
])

/** The rule of `command`; throws by name on one without a rule. */
export function jumpRule(command: string): JumpRule {
  const rule = JUMP_RULES.get(command)
  if (rule === undefined) throw new Error(`the jump to a turn has no rule for ${command}`)
  return rule
}

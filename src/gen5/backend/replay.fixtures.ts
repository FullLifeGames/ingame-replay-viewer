// The invented numbers of the Gen 5 backend's specs (#106 to #110): the Pokémon format and
// the entry of src/gen5's fixtures, a font of printable ASCII, a made-up pin, and the numbers the
// blocks need. The server commands keep pokebw2's `SC_*` names with numbers above any the game
// has; the formats carry names, codes and puts of their own, each argument in a halfword. The
// labels keep pokebw2's names with message IDs of their own, the battle's constants keep theirs
// with values of their own, the battle's clients sit in an order of their own, and each forme
// takes a form of its own.
// scripts/gen5-fixtures-real.test.ts holds that no number here equals the generated one under the
// same name.
import { ADAPTER_LAYOUT } from '../adapter.fixtures.ts'
import type { ArgFormat, BattleNumbers, Bw2Numbers } from '../bw2-numbers.ts'
import { ENTRY } from '../direct-entry.fixtures.ts'
import { GAUGE } from '../hp-numbers.fixtures.ts'
import { TEAM_PKM } from '../pkm.fixtures.ts'
import { TEXT_BOX_CARRIER } from '../text-box.ts'
import { REPLAY_EFFECTS } from './replay-effects.fixtures.ts'
import { REPLAY_TEXT } from './replay-text.fixtures.ts'
import { gen5 } from './names.ts'
import type { ReplayNumbers } from './replay.ts'

/** A format of `argCount` arguments, each written as a halfword. */
const halves = (code: number, argCount: number): ArgFormat => ({
  code,
  argCount,
  puts: Array.from({ length: argCount }, (_, arg) => ({
    bytes: 2,
    fields: [{ arg, mask: 0xffff, shift: 0 }],
  })),
})

/** The printable ASCII characters, the invented font's. */
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i))

/** The invented experience lists of two growth rates, a level's experience rising by a step of its
 * own from a start of its own, at no value the game holds. */
const growthList = (start: number, step: number) =>
  Array.from({ length: 101 }, (_, level) => start + level * step)

/** The invented growth numbers (#199): each base species of @pkmn's Gen 5 data takes the first or
 * the second of two rates in turn, whatever the game gives it. */
const GROWTH: Bw2Numbers['growth'] = {
  rates: Object.fromEntries(
    [...gen5.species]
      .filter(({ name, baseSpecies }) => name === baseSpecies)
      .map(({ id }, i) => [id, i % 2 === 0 ? 'GROWTH_FAST' : 'GROWTH_SLOW']),
  ),
  exp: { GROWTH_FAST: growthList(10_001, 17), GROWTH_SLOW: growthList(20_003, 23) },
}

/** The replay's numbers with the effects' and the battle's constants (#109), which the backend
 * picks once its sequences are wired, the text box (#118) and the gauge (#137). */
export const REPLAY_NUMBERS: ReplayNumbers &
  Pick<Bw2Numbers, 'effects' | 'textBox' | 'gauge' | 'growth'> & {
    readonly battle: Pick<BattleNumbers, 'constants'>
  } = {
  pkm: TEAM_PKM,
  entry: ENTRY,
  font: { chars: ASCII.join('') },
  pokebw2: { repository: 'https://example.invalid/pokebw2.git', commit: 'c0ffee' },
  serverCommands: {
    SC_MSG_SET: 0x6a52,
    SC_MOVE_ANIM: 0x6a07,
    SC_UPDATE_HP_GAUGE: 0x6a22,
    SC_MSG_STD: 0x6a50,
    SC_OP_ADD_HP: 0x6a31,
    SC_DAMAGE_PLURAL: 0x6a15,
    SC_MOVE_MSG: 0x6a11,
    SC_EFFECT_BY_POS: 0x6a44,
    SC_OP_SUBTRACT_HP: 0x6a30,
    SC_USE_HELD_ITEM: 0x6a40,
    SC_MSG_STD_SE: 0x6a51,
    SC_RECALL_MSG: 0x6a24,
    SC_OP_SEND_IN: 0x6a36,
    SC_FAINT: 0x6a27,
    SC_RECALL: 0x6a25,
    SC_OP_ZERO_HP: 0x6a37,
    SC_OP_CLEAR_FOR_SWITCH: 0x6a34,
    SC_SEND_OUT: 0x6a26,
    SC_FAINT_HP_GAUGE: 0x6a28,
    SC_OP_SETUP_ILLUSION: 0x6a35,
    SC_STAT_DOWN_EFFECT: 0x6a66,
    SC_OP_CURE_CONDITION: 0x6a62,
    SC_WEATHER_START: 0x6a67,
    SC_ABILITY_POPUP_OUT: 0x6a6a,
    SC_OP_SET_CONDITION: 0x6a60,
    SC_EFFECT: 0x6a6b,
    SC_OP_LOWER_STAT_STAGE: 0x6a64,
    SC_SET_GAUGE_STATUS: 0x6a61,
    SC_WEATHER_END: 0x6a68,
    SC_OP_RAISE_STAT_STAGE: 0x6a63,
    SC_ABILITY_POPUP_IN: 0x6a69,
    SC_STAT_UP_EFFECT: 0x6a65,
    SC_SUBSTITUTE_CREATE: 0x6a73,
    SC_OP_SET_ITEM: 0x6a70,
    SC_DAMAGE_EFFECT: 0x6a76,
    SC_OP_DELETE_SUBSTITUTE: 0x6a74,
    SC_HIDE_MSG_WINDOW: 0x6a77,
    SC_OP_CONSUME_ITEM: 0x6a71,
    SC_SUBSTITUTE_DELETE: 0x6a75,
    SC_OP_CREATE_SUBSTITUTE: 0x6a72,
    SC_OP_SET_CONDITION_FLAG: 0x6a78,
    SC_OP_BATON_PASS: 0x6a79,
    SC_SET_MON_VISIBLE: 0x6a7a,
    SC_OP_CHANGE_ABILITY: 0x6a7c,
    SC_CONFUSION_DAMAGE: 0x6a7b,
    SC_CHANGE_ABILITY: 0x6a7d,
    SC_EFFECT_BETWEEN_POS: 0x6a7e,
    SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON: 0x6a80,
    SC_OP_CURE_MON_DEPENDENT_CONDITIONS: 0x6a7f,
    SC_ILLUSION_BREAK: 0x6a81,
    SC_OP_CURE_MOVE_CONDITION: 0x6a83,
    SC_OP_CONDITION_TURN_CHECK: 0x6a82,
    SC_SWAP_POS: 0x6a84,
    SC_OP_ADD_FIELD_EFFECT: 0x6a85,
    SC_OP_ADD_FIELD_EFFECT_DEPEND_MON: 0x6a87,
    SC_OP_REMOVE_FIELD_EFFECT: 0x6a86,
    SC_OP_UPDATE_MOVE: 0x6a88,
    SC_OP_UPDATE_USED_MOVE: 0x6a89,
    SC_TRANSFORM: 0x6a8a,
  },
  argFormats: {
    HALF_ONE: halves(0x41, 1),
    HALF_TWO: halves(0x42, 2),
    HALF_THREE: halves(0x43, 3),
    HALF_FOUR: halves(0x44, 4),
    HALF_FIVE: halves(0x4a, 5),
    HALF_SIX: halves(0x4b, 6),
    // Two halfwords and a word, for the packed mon IDs of the turn check (#202).
    HALF_TWO_WORD: {
      code: 0x45,
      argCount: 3,
      puts: [
        ...halves(0x45, 2).puts,
        { bytes: 4, fields: [{ arg: 2, mask: 0xffffffff, shift: 0 }] },
      ],
    },
    // A halfword and a word, for a field effect's number and the raw value of its condition (#202).
    HALF_ONE_WORD: {
      code: 0x46,
      argCount: 2,
      puts: [
        ...halves(0x46, 1).puts,
        { bytes: 4, fields: [{ arg: 1, mask: 0xffffffff, shift: 0 }] },
      ],
    },
    SAY: halves(0x48, 0),
    SAY_SE: halves(0x49, 0),
  },
  commandFormats: {
    SC_MSG_SET: 'SAY',
    SC_MOVE_ANIM: 'HALF_FOUR',
    SC_UPDATE_HP_GAUGE: 'HALF_ONE',
    SC_MSG_STD: 'SAY',
    SC_OP_ADD_HP: 'HALF_TWO',
    SC_DAMAGE_PLURAL: 'HALF_THREE',
    SC_MOVE_MSG: 'HALF_TWO',
    SC_EFFECT_BY_POS: 'HALF_TWO',
    SC_OP_SUBTRACT_HP: 'HALF_TWO',
    SC_USE_HELD_ITEM: 'HALF_ONE',
    SC_MSG_STD_SE: 'SAY_SE',
    SC_RECALL_MSG: 'HALF_TWO',
    SC_OP_SEND_IN: 'HALF_FOUR',
    SC_FAINT: 'HALF_ONE',
    SC_RECALL: 'HALF_TWO',
    SC_OP_ZERO_HP: 'HALF_ONE',
    SC_OP_CLEAR_FOR_SWITCH: 'HALF_ONE',
    SC_SEND_OUT: 'HALF_FOUR',
    SC_FAINT_HP_GAUGE: 'HALF_TWO',
    SC_OP_SETUP_ILLUSION: 'HALF_ONE',
    SC_STAT_DOWN_EFFECT: 'HALF_THREE',
    SC_OP_CURE_CONDITION: 'HALF_ONE',
    SC_WEATHER_START: 'HALF_TWO',
    SC_ABILITY_POPUP_OUT: 'HALF_ONE',
    SC_OP_SET_CONDITION: 'HALF_THREE',
    SC_EFFECT: 'HALF_ONE',
    SC_OP_LOWER_STAT_STAGE: 'HALF_THREE',
    SC_SET_GAUGE_STATUS: 'HALF_TWO',
    SC_WEATHER_END: 'HALF_ONE',
    SC_OP_RAISE_STAT_STAGE: 'HALF_THREE',
    SC_ABILITY_POPUP_IN: 'HALF_ONE',
    SC_STAT_UP_EFFECT: 'HALF_THREE',
    SC_SUBSTITUTE_CREATE: 'HALF_ONE',
    SC_OP_SET_ITEM: 'HALF_TWO',
    SC_DAMAGE_EFFECT: 'HALF_THREE',
    SC_OP_DELETE_SUBSTITUTE: 'HALF_ONE',
    SC_HIDE_MSG_WINDOW: 'HALF_ONE',
    SC_OP_CONSUME_ITEM: 'HALF_TWO',
    SC_SUBSTITUTE_DELETE: 'HALF_ONE',
    SC_OP_CREATE_SUBSTITUTE: 'HALF_TWO',
    SC_OP_SET_CONDITION_FLAG: 'HALF_TWO',
    SC_OP_BATON_PASS: 'HALF_TWO',
    SC_SET_MON_VISIBLE: 'HALF_TWO',
    SC_OP_CHANGE_ABILITY: 'HALF_TWO',
    SC_CONFUSION_DAMAGE: 'HALF_ONE',
    SC_CHANGE_ABILITY: 'HALF_TWO',
    SC_EFFECT_BETWEEN_POS: 'HALF_THREE',
    SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON: 'HALF_ONE',
    SC_OP_CURE_MON_DEPENDENT_CONDITIONS: 'HALF_TWO',
    SC_SWAP_POS: 'HALF_THREE',
    SC_OP_ADD_FIELD_EFFECT: 'HALF_ONE_WORD',
    SC_OP_ADD_FIELD_EFFECT_DEPEND_MON: 'HALF_TWO',
    SC_OP_REMOVE_FIELD_EFFECT: 'HALF_ONE',
    SC_OP_UPDATE_MOVE: 'HALF_FIVE',
    SC_OP_UPDATE_USED_MOVE: 'HALF_SIX',
    SC_ILLUSION_BREAK: 'HALF_ONE',
    SC_TRANSFORM: 'HALF_TWO',
    SC_OP_CURE_MOVE_CONDITION: 'HALF_TWO',
    SC_OP_CONDITION_TURN_CHECK: 'HALF_TWO_WORD',
  },
  messages: { formats: ['SAY', 'SAY_SE'], soundCommand: 'SC_MSG_STD_SE', argEnd: 0x7e5d0000 },
  adapter: ADAPTER_LAYOUT,
  queueSize: 0x30,
  text: REPLAY_TEXT,
  flow: {
    damageKinds: { resisted: 12, super: 17, plain: 15 },
    recoverEffect: 0x6d3,
    switchEffects: { switchOut: 0x6d9, drag: 0x6df },
    selfSwitchEffects: { MOVE_U_TURN: 0x6f1, MOVE_VOLT_SWITCH: 0x6eb },
    dragEffects: { MOVE_CIRCLE_THROW: 0x6fd, MOVE_DRAGON_TAIL: 0x6fb },
    batonPassFlag: 0x11,
    faintGaugeFlag: 3,
    chargeRelease: 0x1d,
  },
  effects: REPLAY_EFFECTS,
  battle: {
    single: { clientCount: 4, posClientIds: [3, 2], clients: { player: 3, opponent: 2 } },
    double: { clientCount: 4, posClientIds: [2, 3, 3, 2], clients: { player: 3, opponent: 2 } },
    posNone: 9,
    monIds: { firstByClient: [30, 20, 10, 40], perClient: 9 },
    constants: {
      BATTLEMON_SPEED_STAGE: 0x55,
      CONDITION_BURN: 0x2e,
      BTL_WEATHER_RAIN: 0x3a,
      BATTLEMON_ATTACK_STAGE: 0x51,
      CONDITION_PARALYSIS: 0x29,
      BATTLEMON_SP_DEFENSE_STAGE: 0x54,
      BTL_WEATHER_SANDSTORM: 0x3c,
      CONDITION_POISON: 0x2c,
      BATTLEMON_DEFENSE_STAGE: 0x52,
      BTL_WEATHER_SUN: 0x39,
      CONDITION_SLEEP: 0x2a,
      BATTLEMON_SP_ATTACK_STAGE: 0x53,
      BATTLEMON_EVASION_STAGE: 0x57,
      BATTLEMON_ACCURACY_STAGE: 0x5a,
      BTL_WEATHER_HAIL: 0x3b,
      BTL_WEATHER_NONE: 0x41,
      CONDITION_FREEZE: 0x2b,
      CONDITION_NONE: 0x28,
      CONDITION_CONFUSION: 0x2f,
      CONDITION_PERISH_SONG: 0x33,
      CONDITION_MEAN_LOOK: 0x36,
      CONDITION_LEECH_SEED: 0x31,
      CONDITION_BIND: 0x34,
      CONDITION_ENCORE: 0x37,
      CONDITION_TAUNT: 0x38,
      CONDITION_TORMENT: 0x39,
      CONDITION_DISABLE: 0x3d,
      CONDITION_HEAL_BLOCK: 0x3e,
      CONDITION_CHOICE_LOCK: 0x47,
      TYPE_EFFECTIVENESS_HALF: 0x5c,
      TYPE_EFFECTIVENESS_DOUBLE: 0x5f,
      TYPE_EFFECTIVENESS_NORMAL: 0x5d,
      TYPE_EFFECTIVENESS_QUARTER: 0x5b,
      TYPE_EFFECTIVENESS_QUADRUPLE: 0x61,
    },
  },
  // A text box of its own: the buffer's members in an order and widths of their own, every
  // character 8 pixels wide but the space, a window of 31 such characters and three lines a page.
  textBox: {
    stringWork: { name: 'sWork', kind: 'bss', address: 0x0229a3c0, module: 'ov167' },
    mainModule: 52,
    viewCore: 68,
    strbuf: 76,
    strBuf: {
      size: 20,
      align: 4,
      fields: {
        length: { offset: 0, size: 4 },
        magic: { offset: 8, size: 4 },
        size: { offset: 12, size: 4 },
        chars: { offset: 16, size: 2 },
      },
    },
    constants: { STRBUF_MAGIC: 0x2468ace1, CHAR_EOM: 0xfffa, CHAR_NEWLINE: 0xfff8 },
    room: 0xb4,
    windowWidth: 248,
    pageLines: 3,
    advances: Object.fromEntries(ASCII.map((char) => [char, char === ' ' ? 2 : 8])),
    carrier: TEXT_BOX_CARRIER,
  },
  // The gauge of the HP numbers' hide (#137).
  gauge: GAUGE,
  // The forms of the formes the test replays hold, and two more (#140): each at a form of its
  // own inside the member's five bits, apart from each other and from a base form's 0.
  forms: {
    'Landorus-Therian': 9,
    'Thundurus-Therian': 13,
    'Rotom-Heat': 21,
    'Rotom-Wash': 6,
    'Keldeo-Resolute': 27,
    'Kyurem-Black': 17,
  },
  growth: GROWTH,
}

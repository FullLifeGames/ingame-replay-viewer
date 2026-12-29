// The instruction stream, version 22 (plan §2): the numbers both sides of the seam share. The C
// side is rom/gen3/include/replay_stream.h; format.test.ts holds the two equal, name by name
// (`OP.sendOut` is REPLAY_OP_SEND_OUT). The stream is little-endian; it starts with its version.
//
// The order rules (#18): a stream that breaks one is refused by the encoder, the decoder
// (order.ts) and the ROM's validator alike.
// 1. INTRO comes at most once, as the first instruction.
// 2. SEND_OUT needs INTRO before it and a position that has had no battler out yet.
//    In a double a side's right SEND_OUT comes before its left one, whose throw brings both
//    battlers out. Until then the right position has no battler out.
// 3. SWITCH_IN needs a position whose battler left by WITHDRAW or FAINT.
// 4. Each position that an op in ORDER.onFieldOps names has a battler out; WITHDRAW and FAINT take
//    it off. An ANIM of ORDER.freeAnims is free: the game plays the weather animations and a
//    terrain's background fade with no battler out, after a double KO. MOVE's target may also name
//    a position whose battler left and that has had none since: the game plays Spikes after the
//    foe's Explosion at the empty place (#146). A FORM_CHANGE with no look, which draws nothing, may
//    also name a position whose battler fainted and that has had none since: the Pokémon takes its
//    own species back (#271).
// 5. TOGETHER plays the next ops at the same time (#160): two or more, all HIT or all HP, each at a
//    position of its own.
// 6. Every other op is free: PRINT, TURN, WEATHER, END, FLUSH_TEXT_BOX, MOVE_TYPE, PAUSE,
//    PRINT_WAIT, TERRAIN, and STATUS, ITEM and MAX_HP, which name a party slot (Heal Bell reaches
//    the whole party, and a benched Pokémon comes back with another maximum).
//    An op from 0x20 on is free by rule (#146): ORDER's masks hold a bit for ops below 32 alone.
// 7. PRINT_WAIT stands right before a PRINT (#146).
// 8. CHOOSE (#191) opens its menu for the battler of a near position (#251), the right one in a
//    double alone: a turn's CHOOSE and a revival's (#231) need that battler out, a switch's CHOOSE
//    needs it out (U-turn, before its WITHDRAW) or gone by WITHDRAW or FAINT.
// 9. A replay holds one END, last. A live stream (#192) grows by parts, and the instructions it
//    holds end with CHOOSE, with PART_END (#265) or with its one END, as each part the page appends
//    does (live.ts). So every op but those three has an op after it, which PRINT, TOGETHER and
//    rule 7 read.
// 10. MON (#258) is for a live stream alone. It names a party slot that no SEND_OUT, SWITCH_IN or
//    ILLUSION_OFF has brought to the field yet.
// 11. DISGUISE (#258) stands right before the SEND_OUT or SWITCH_IN of its near position, and names
//    another slot than that op does: the Pokémon that comes in shows the one in DISGUISE's slot.
// 12. PART_END (#265) is for a live stream alone: it ends a part that opens no menu.
//
// Every operand that names a party slot names one that holds a Pokémon: the table's, or that of a
// MON before it.

import type { BoostID, StatusName } from '@pkmn/data'

import type { Side } from '../../script/types'

/** The stream header's values and where the team tables and the instructions start. */
export const STREAM = {
  version: 22,
  headerSize: 0x14,
  sideCount: 2,
  partySize: 6,
  trainersOffset: 0x14,
  monsOffset: 0x44,
  tablesEnd: 0x164,
} as const

/** Byte offsets of the stream header's fields; the three bytes from `reserved` on are 0. */
export const STREAM_OFFSET = {
  version: 0x00,
  headerSize: 0x02,
  trainerSize: 0x04,
  monSize: 0x05,
  battleType: 0x06,
  flags: 0x07,
  instructionsOffset: 0x08,
  instructionsLength: 0x0c,
  background: 0x10,
  reserved: 0x11,
} as const

/** A trainer of the trainer table: near first, then far. */
export const TRAINER = { size: 24, nameLength: 20 } as const

export const TRAINER_OFFSET = { name: 0, trainerPic: 20, teamSize: 22, revealed: 23 } as const

/**
 * A Pokémon of a party table. `maxHpLimit` is the lowest max HP a mon may not have: the
 * expansion's `INSTANT_HP_BAR_DROP` (`battle_controllers.h`), which the health bar reads as "empty
 * the bar at once". The ROM's validator refuses a mon at or above it, and so does the decoder.
 */
export const MON = { size: 24, nicknameLength: 13, maxHpLimit: 0x7fff } as const

export const MON_OFFSET = {
  species: 0,
  maxHp: 2,
  level: 4,
  gender: 5,
  shiny: 6,
  reserved: 7,
  nickname: 8,
  gigantamax: 21,
  reservedTail: 22,
} as const

/** Byte offsets of MON's operands (#258): the party it fills, then a party table's record. */
export const MON_OP_OFFSET = { side: 0, slot: 1, mon: 2 } as const

/**
 * Byte offsets of SET's operands (#258): the party slot, five stats of 16 bits in the order of the
 * expansion's `enum Stat` after HP, then four move places as CHOOSE's.
 */
export const SET_OFFSET = { side: 0, slot: 1, stats: 2, moves: 12 } as const

/** Where a side's trainer sits in the stream. */
export function trainerOffset(side: Side): number {
  return STREAM.trainersOffset + SIDE[side] * TRAINER.size
}

/** Where a mon of a side's party table sits in the stream. */
export function monOffset(side: Side, slot: number): number {
  return STREAM.monsOffset + (SIDE[side] * STREAM.partySize + slot) * MON.size
}

/** Each instruction is `u8 op, u8 size`, then `size` bytes of operands. */
export const INSTRUCTION = { headerSize: 2 } as const

export const OP = {
  end: 0x00,
  turn: 0x01,
  print: 0x02,
  intro: 0x03,
  sendOut: 0x04,
  withdraw: 0x05,
  switchIn: 0x06,
  move: 0x07,
  hit: 0x08,
  hp: 0x09,
  faint: 0x0a,
  status: 0x0b,
  stat: 0x0c,
  anim: 0x0d,
  weather: 0x0e,
  volatile: 0x0f,
  ability: 0x10,
  item: 0x11,
  itemPopUp: 0x12,
  trapTurn: 0x13,
  flushTextBox: 0x14,
  formChange: 0x15,
  showMon: 0x16,
  tera: 0x17,
  moveType: 0x18,
  megaEvolve: 0x19,
  zPower: 0x1a,
  pause: 0x1b,
  dynamax: 0x1c,
  dynamaxEnd: 0x1d,
  together: 0x1e,
  illusionOff: 0x1f,
  printWait: 0x20,
  terrain: 0x21,
  choose: 0x22,
  maxHp: 0x23,
  mon: 0x24,
  disguise: 0x25,
  set: 0x26,
  partEnd: 0x27,
} as const

export type Op = keyof typeof OP

/** The operand size of each op but PRINT, whose text sets its own (PRINT_SIZE). */
export const OP_SIZE = {
  end: 1,
  turn: 2,
  intro: 0,
  sendOut: 5,
  withdraw: 1,
  switchIn: 5,
  move: 5,
  hit: 2,
  hp: 3,
  faint: 1,
  status: 3,
  stat: 4,
  anim: 2,
  weather: 1,
  volatile: 3,
  ability: 4,
  item: 4,
  itemPopUp: 4,
  trapTurn: 3,
  flushTextBox: 0,
  formChange: 5,
  showMon: 1,
  tera: 2,
  moveType: 1,
  megaEvolve: 3,
  zPower: 1,
  pause: 2,
  dynamax: 1,
  dynamaxEnd: 1,
  together: 1,
  illusionOff: 2,
  printWait: 1,
  terrain: 1,
  choose: 31,
  maxHp: 6,
  mon: 26,
  disguise: 2,
  set: 28,
  partEnd: 0,
} as const satisfies Record<Exclude<Op, 'print'>, number>

/** PRINT's operand: its text in the game's charset and EOS, one glyph at least. */
export const PRINT_SIZE = { min: 2, max: 255 } as const

/**
 * CHOOSE's menus and move places (#191): the action menu first, the party list at once, or the list
 * of Revival Blessing, which takes a fainted Pokémon alone and refuses B (#231); four move places of
 * four bytes each. B leaves the action menu or the switch's list for the other place where `back`
 * is set, and picks nothing there without it. `takenNone` says that no other place has picked a
 * switch (#251).
 */
export const CHOOSE = {
  menuTurn: 0,
  menuSwitch: 1,
  menuRevive: 2,
  moveCount: 4,
  moveSize: 4,
  takenNone: 6,
} as const

/** Where a move place's fields sit inside the place. */
export const CHOOSE_MOVE_OFFSET = { move: 0, pp: 2, maxPp: 3 } as const

/** Byte offsets of CHOOSE's operands. */
export const CHOOSE_OFFSET = {
  menu: 0,
  moves: 1,
  gimmick: 17,
  trapped: 18,
  order: 19,
  position: 25,
  taken: 26,
  back: 27,
  gimmickValue: 28,
  gigantamax: 30,
} as const

/**
 * What START switches on in a turn's move menu (#252), numbered as the expansion's `GIMMICK_*`.
 * `gimmickValue` is the type Tera takes on or the crystal of a Z-Move, an item, and 0 beside any
 * other. `gigantamax` says that a Dynamax of the Pokémon is a Gigantamax, so its menu names the
 * G-Max Move, also in the turns after the Dynamax, which offer nothing.
 */
export const GIMMICK = {
  none: 0,
  mega: 1,
  ultraBurst: 2,
  zMove: 3,
  dynamax: 4,
  tera: 5,
} as const

export const SIDE = { near: 0, far: 1 } as const satisfies Record<Side, number>

/** A single or a double, in the stream header. */
export const BATTLE_TYPE = { single: 0, double: 1 } as const

export type BattleType = keyof typeof BATTLE_TYPE

/**
 * The stream header's flags byte (#192). A live stream grows while the battle plays: it may end
 * with CHOOSE or PART_END, and the page appends the next part. `hpNumbers` (#218) says that the near
 * side's HP are the Pokémon's own numbers, so its healthbox prints them. Any other bit is unknown and
 * refused.
 */
export const STREAM_FLAG = { live: 0x01, hpNumbers: 0x02 } as const

/**
 * The background the battle plays on (#219), in the stream header, numbered as the expansion's
 * `BATTLE_ENVIRONMENT_*` up to the last one that has a picture of its own.
 */
export const BACKGROUND = {
  grass: 0,
  longGrass: 1,
  sand: 2,
  underwater: 3,
  water: 4,
  pond: 5,
  mountain: 6,
  cave: 7,
  building: 8,
  plain: 9,
  frontier: 10,
  gym: 11,
  leader: 12,
  magma: 13,
  aqua: 14,
  sidney: 15,
  phoebe: 16,
  glacia: 17,
  drake: 18,
  champion: 19,
  groudon: 20,
  kyogre: 21,
  rayquaza: 22,
} as const

/** The background of a stream that names none: the one a recorded link battle has in the game. */
export const DEFAULT_BACKGROUND = 'frontier' satisfies keyof typeof BACKGROUND

/**
 * Where a battler stands (#160), numbered as the expansion's `B_POSITION_*`. `near` and `far` are
 * the left positions, with the numbers of their sides; a single has these two alone. An operand
 * that names a battler holds a position, under the name `side`.
 */
export const POSITION = { near: 0, far: 1, nearRight: 2, farRight: 3 } as const

export type BattlerPosition = keyof typeof POSITION

const SIDE_OF = {
  near: 'near',
  far: 'far',
  nearRight: 'near',
  farRight: 'far',
} as const satisfies Record<BattlerPosition, Side>

/** The side a position belongs to. */
export const sideOf = (position: BattlerPosition): Side => SIDE_OF[position]

export const GENDER = { male: 0, female: 1, none: 2 } as const

export const OUTCOME = { nearWon: 0, farWon: 1, tie: 2, unknown: 3 } as const

export const STATUS = {
  none: 0,
  slp: 1,
  psn: 2,
  brn: 3,
  frz: 4,
  par: 5,
  tox: 6,
} as const satisfies Record<StatusName | 'none', number>

/**
 * The weathers; the ROM's table maps each to a `B_WEATHER_*`. The last three are the primal ones
 * (#227), which last while a Pokémon with their ability is out: Primordial Sea's heavy rain,
 * Desolate Land's harsh sunlight and Delta Stream's strong winds.
 */
export const WEATHER = {
  none: 0,
  rain: 1,
  sun: 2,
  sand: 3,
  hail: 4,
  snow: 5,
  heavyRain: 6,
  harshSun: 7,
  strongWinds: 8,
} as const

/**
 * The terrain whose background the game keeps while it lasts (#146); the ROM's table maps each to
 * the expansion's `enum BattleTerrain`.
 */
export const TERRAIN = { none: 0, electric: 1, grassy: 2, misty: 3, psychic: 4 } as const

/** The order of the expansion's `enum Stat`, which starts with STAT_HP = 0. */
export const STAT = {
  atk: 1,
  def: 2,
  spe: 3,
  spa: 4,
  spd: 5,
  accuracy: 6,
  evasion: 7,
} as const satisfies Record<BoostID, number>

/** Which stat arrows a STAT shows: none, those of one stat, or those of several. */
export const ARROWS = { none: 0, one: 1, several: 2 } as const

export const EFFECTIVENESS = { normal: 0, super: 1, resisted: 2 } as const

export const VOLATILE = { substitute: 1 } as const

/** Our animation ids; #6's C table maps each to a B_ANIM_*, a status or a volatile animation. */
export const ANIM = {
  substituteFade: 1,
  heldItemEffect: 2,
  heldItemBerry: 3,
  rainContinues: 4,
  sunContinues: 5,
  sandstormContinues: 6,
  hailContinues: 7,
  leechSeedDrain: 8,
  focusPunchSetup: 9,
  wishHeal: 10,
  itemSteal: 11,
  statusPsn: 12,
  statusBrn: 13,
  statusSlp: 14,
  statusPrz: 15,
  statusFrz: 16,
  simpleHeal: 17,
  snowContinues: 18,
  hangedOn: 19,
  restoreBg: 20,
  infatuation: 21,
  confusion: 22,
  protectedItself: 23,
  strongWinds: 24,
} as const

/**
 * The pauses of the battle scripts; the ROM's table maps each to a `B_WAIT_TIME_*`, `five` to the
 * 5 frames of the scripts that write `pause 5` (#172), and `none` to no frame: the wait after a
 * line whose script shows its next thing with no `waitmessage` (#146).
 */
export const WAIT = { shortest: 0, short: 1, med: 2, long: 3, five: 4, none: 5 } as const

/**
 * What a FORM_CHANGE shows (#171): the form change animation, the disguise's breaking
 * (Mimikyu), or nothing, as the game changes a form at a switch-out (Palafin's Zero to Hero).
 * The last three are the animations that hide every healthbox (#203): the Primal Reversion, whose
 * picture follows the orb the mon holds, so an ITEM comes before it; Ultra Burst; Power Construct.
 */
export const FORM_LOOK = {
  change: 0,
  disguise: 1,
  none: 2,
  primal: 3,
  ultraBurst: 4,
  powerConstruct: 5,
} as const

/**
 * PAUSE's lead: the frames the ROM waits past the wait, one less than the commands the game's
 * script runs between its pause and its pop-up, one a frame (#172). Trace's and the form changes'
 * scripts run four.
 */
export const PAUSE = { leadMax: 3 } as const

/**
 * The masks of the order rules, as bits by OP and ANIM number: the ops whose operands name
 * positions with a battler out (WITHDRAW, MOVE, HIT, HP, FAINT, STAT, ANIM, VOLATILE, ABILITY,
 * ITEM_POP_UP, TRAP_TURN, FORM_CHANGE, SHOW_MON, TERA, MEGA_EVOLVE, Z_POWER, DYNAMAX, DYNAMAX_END,
 * ILLUSION_OFF), and the anims that need none: the six weathers' and the background fade.
 * order.test.ts holds each mask equal to the OR of those names, read unsigned as the C masks are.
 * ILLUSION_OFF, op 0x1f, takes the last of the 32 bits. An op from 0x20 on is free by rule, and
 * both sides read a bit below 32 alone (#146, D6).
 */
export const ORDER = { onFieldOps: 0xb6edb7a0, freeAnims: 0x11400f0 } as const

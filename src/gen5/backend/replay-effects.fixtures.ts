// The invented numbers of the Gen 5 backend's effects (#109, #142), REPLAY_NUMBERS' key
// `effects`: the effects, flags and values with numbers of our own, and the abilities and moves
// by pokebw2's names in an order of their own. scripts/gen5-fixtures-real.test.ts holds that no
// number here equals the generated one under the same name.
import type { EffectNumbers } from '../bw2-flow-numbers.ts'

export const REPLAY_EFFECTS: EffectNumbers = {
  addEffects: {
    CONDITION_SLEEP: 0x6e1,
    CONDITION_POISON: 0x6e3,
    CONDITION_BURN: 0x6e5,
    CONDITION_PARALYSIS: 0x6e7,
    CONDITION_FREEZE: 0x6e9,
    CONDITION_CONFUSION: 0x6eb,
  },
  damageEffects: { CONDITION_POISON: 0x6ed, CONDITION_BURN: 0x6ef },
  conditionValues: {
    permanent: 0x1e40,
    badlyPoisoned: 0x1e57,
    sleep: 0x2c90,
    rest: 0x2c70,
    confusion: 0x2cb0,
  },
  // A condition's value holds its turns in steps of 0x1000, thirteen values of them, and what
  // else it names below: turns of our own for each condition.
  moveConditions: {
    perishSong: 0x72e4,
    trapper: { base: 0x1e60, perMon: 0x4a8 },
    seeder: { base: 0x3a10, perPos: 0x5c0 },
    binder: { base: 0x9130, perMon: 3, perMove: 7 },
    encore: { base: 0x5048, acted: 0x1000, perMove: 5 },
    taunt: { base: 0x4e50, acted: 0x1000 },
    torment: 0x7d10,
    disable: { base: 0x6030, acted: 0x1000, perMove: 9 },
    healBlock: 0x6e40,
    choiceLock: { base: 0x7e30, perMove: 13 },
    imprison: { effect: 0x35, base: 0x8a00, perMon: 0x4c0 },
    leechSeedEffect: 0x6fb,
    bindEffects: {
      MOVE_FIRE_SPIN: 0x6fd,
      MOVE_WRAP: 0x6ff,
      MOVE_BIND: 0x701,
      MOVE_CLAMP: 0x703,
      MOVE_SAND_TOMB: 0x705,
      MOVE_MAGMA_STORM: 0x707,
      MOVE_WHIRLPOOL: 0x709,
    },
  },
  turnCheck: {
    walked: 9,
    emptyMonIds: [77, 90, 81, 66],
    monIdBits: 7,
    turns: { step: 0x1000, values: 13 },
  },
  fieldEffects: {
    trickRoom: { effect: 0x31, value: 0x3030 },
    gravity: { effect: 0x32, value: 0x3040 },
    wonderRoom: { effect: 0x33, value: 0x3050 },
    magicRoom: { effect: 0x34, value: 0x3060 },
  },
  badlyPoisonedGauge: 0x2d,
  weatherTurns: 0x5a,
  sideMask: 0x5,
  sandEffects: { hit: 0x6f3, after: 0x6f5 },
  hideWindow: 5,
  focusEffect: 0x6f9,
  memberInAbilities: [
    'ABILITY_SAND_STREAM',
    'ABILITY_DRIZZLE',
    'ABILITY_INTIMIDATE',
    'ABILITY_PRESSURE',
  ],
  noEffectAbilities: [
    'ABILITY_STICKY_HOLD',
    'ABILITY_VOLT_ABSORB',
    'ABILITY_FLASH_FIRE',
    'ABILITY_WATER_ABSORB',
    'ABILITY_STORM_DRAIN',
    'ABILITY_SAP_SIPPER',
    'ABILITY_DRY_SKIN',
    'ABILITY_MOTOR_DRIVE',
    'ABILITY_LIGHTNING_ROD',
    'ABILITY_TELEPATHY',
  ],
  flashFireFlag: 0x13,
  stealLook: 0x1b,
  typedInBattle: [
    'MOVE_NATURAL_GIFT',
    'MOVE_TECHNO_BLAST',
    'MOVE_WEATHER_BALL',
    'MOVE_HIDDEN_POWER',
    'MOVE_JUDGMENT',
  ],
  stickyHoldMoves: ['MOVE_SWITCHEROO', 'MOVE_TRICK'],
  trappingMoves: ['MOVE_SPIDER_WEB', 'MOVE_BLOCK', 'MOVE_MEAN_LOOK'],
}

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
  moveConditions: {
    perishSong: 0x2ce4,
    trapper: { base: 0x1e60, perMon: 0x4a8 },
    seeder: { base: 0x3a10, perPos: 0x5c0 },
    binder: { base: 0x1f30, perMon: 0x44, perMove: 0x2d0 },
    encore: { base: 0x1c48, acted: 0x1b4, perMove: 0x58 },
    taunt: { base: 0x3e50, acted: 0x1c4 },
    leechSeedEffect: 0x6fb,
    bindEffects: { MOVE_FIRE_SPIN: 0x6fd, MOVE_WRAP: 0x6ff },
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

// Phrases for Z-Moves (#131): the lines of `BattleScript_ZMoveActivateDamaging` and
// `BattleScript_ZMoveActivateStatus`, the lines of `gZEffectStringIds` that `SetZEffect` says
// (src/battle_z_move.c, #171), and the line of a Z-Move through protection
// (`BattleScript_CouldntFullyProtect`). `CancelerZMoves` sets B_SCR to the Z-Move's user.
import { Dex } from '@pkmn/dex'

import { type Mon, nameAtStart, ownerAtStart } from './names'
import { tagged } from './template'

export const Z_TEMPLATES = {
  zPower: tagged('STRINGID_ZPOWERSURROUNDS', (who: Mon) => {
    return `${nameAtStart(who)} surrounded itself with its Z-Power!`
  }),
  zUnleashed: tagged('STRINGID_ZMOVEUNLEASHED', (who: Mon) => {
    return `${nameAtStart(who)} unleashes its full-force Z-Move!`
  }),
  zAllStatsUp: tagged('STRINGID_ZMOVEALLSTATSUP', (who: Mon) => {
    return `${nameAtStart(who)} boosted its stats using its Z-Power!`
  }),
  zResetStats: tagged('STRINGID_ZMOVERESETSSTATS', (who: Mon) => {
    return `${nameAtStart(who)} returned its decreased stats to normal using its Z-Power!`
  }),
  zBoostCrit: tagged('STRINGID_ZMOVEZBOOSTCRIT', (who: Mon) => {
    return `${nameAtStart(who)} boosted its critical-hit ratio using its Z-Power!`
  }),
  zRestoreHp: tagged('STRINGID_ZMOVERESTOREHP', (who: Mon) => {
    return `${nameAtStart(who)} restored its HP using its Z-Power!`
  }),
  // Z_EFFECT_RESTORE_REPLACEMENT_HP says it at the move with the user as B_SCR, and
  // `BattleScript_HealReplacementZMove` with the Pokémon that comes in.
  zHpTrap: tagged('STRINGID_ZMOVEHPTRAP', (who: Mon) => {
    return `${ownerAtStart(who)} HP was restored by the Z-Power!`
  }),
  // With the protected target as B_DEF.
  notFullyProtected: tagged('STRINGID_COULDNTFULLYPROTECT', (who: Mon) => {
    return `${nameAtStart(who)} couldn't fully protect itself and got hurt!`
  }),
}

const ALL_STATS = ['atk', 'def', 'spa', 'spd', 'spe'] as const

/**
 * Whether the Z-Power of the status move `move` raises each of the five stats by one, as @pkmn's
 * `zMove.boost` gives it: the expansion's Z_EFFECT_ALL_STATS_UP_1, which says the all-stats line
 * first (`scripts/gen3-text-sets.test.ts`).
 */
export function saysAllStatsUp(move: string): boolean {
  const boost = Dex.moves.get(move).zMove?.boost
  if (boost === undefined) return false
  return (
    Object.keys(boost).length === ALL_STATS.length && ALL_STATS.every((stat) => boost[stat] === 1)
  )
}

export const zPowerSurrounds = (who: Mon) => Z_TEMPLATES.zPower.render(who)
export const zUnleashed = (who: Mon) => Z_TEMPLATES.zUnleashed.render(who)
export const zAllStatsUp = (who: Mon) => Z_TEMPLATES.zAllStatsUp.render(who)
export const notFullyProtected = (who: Mon) => Z_TEMPLATES.notFullyProtected.render(who)
export const zResetStats = (who: Mon) => Z_TEMPLATES.zResetStats.render(who)
export const zBoostCrit = (who: Mon) => Z_TEMPLATES.zBoostCrit.render(who)
export const zRestoreHp = (who: Mon) => Z_TEMPLATES.zRestoreHp.render(who)
export const zHpTrap = (who: Mon) => Z_TEMPLATES.zHpTrap.render(who)

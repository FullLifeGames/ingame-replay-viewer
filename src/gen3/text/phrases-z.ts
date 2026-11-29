// Phrases for Z-Moves (#131): the lines of `BattleScript_ZMoveActivateDamaging` and
// `BattleScript_ZMoveActivateStatus`, the all-stats line `SetZEffect` says for
// Z_EFFECT_ALL_STATS_UP_1 (src/battle_z_move.c), and the line of a Z-Move through protection
// (`BattleScript_CouldntFullyProtect`).
import { Dex } from '@pkmn/dex'

import { type Mon, nameAtStart } from './names'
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

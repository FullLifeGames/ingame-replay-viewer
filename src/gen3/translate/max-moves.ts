// A Max Move's weather as the pinned game plays it (#135, plan D6). A Max Move's effect sets the
// weather in `HandleSetEffectWeather` (src/battle_set_effect.c), which runs
// `BattleScript_MoveEffectSetWeather` (data/battle_scripts_1.s): `playanimation` of
// B_ANIM_MAX_SET_WEATHER, then the weather's line from `gMoveWeatherChangeStringIds`. That
// animation's script, `gBattleAnimGeneral_SetWeather` (data/battle_anim_scripts.s), asks
// `AnimTask_GetWeatherToSet` for the weather and jumps to the script its B_ANIM_*_CONTINUES plays,
// so the stream plays the weather's own animation in its place. A weather move's start plays none,
// since the move's animation carries it. `scripts/gen3-dynamax.test.ts` holds these scripts
// against the pinned tree.
import { Dex } from '@pkmn/dex'

import type { Context, EventOf } from './context'

/**
 * Whether a Max Move starts the weather: the log names no cause, and the last move of the turn
 * before it is one that @pkmn marks `isMax`.
 */
export function byMaxMove(event: EventOf<'weather'>, ctx: Context): boolean {
  if (event.phase !== 'start' || event.cause !== undefined) return false
  for (const earlier of ctx.script.events.slice(0, ctx.at).toReversed()) {
    if (earlier.kind === 'turn') return false
    if (earlier.kind === 'move') return Boolean(Dex.moves.get(earlier.move).isMax)
  }
  return false
}

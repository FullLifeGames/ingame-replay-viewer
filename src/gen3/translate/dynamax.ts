// A Dynamax's start and end as the pinned game plays them (#135, plan D3 to D5). The start:
// `ActivateDynamax` (src/battle_dynamax.c) runs `BattleScript_DynamaxBegins`, which empties the
// text box (`flushtextbox`) and says STRINGID_TIMETODYNAMAX, or STRINGID_TIMETOGIGANTAMAX where
// `jumpifcangigantamax` takes it, before the switch-in and `B_ANIM_DYNAMAX_GROWTH`. Its line that
// names the Pokémon waits on B_SHOW_DYNAMAX_MESSAGE, which `include/config/battle.h` sets FALSE,
// so the start names no Pokémon. The end: `HandleEndTurnDynamax` (src/battle_end_turn.c)
// runs `BattleScript_DynamaxEnds` after the third turn, and `undodynamax` (`BS_UndoDynamax`) runs
// `BattleScript_DynamaxEnds_Ret` from `BattleScript_DoSwitchOut` and `BattleScript_FaintBattler`;
// each empties the text box and plays `B_ANIM_FORM_CHANGE` with no line. The stream has no state
// for the growth and the shrink, so each is a mechanic gap. `scripts/gen3-dynamax.test.ts` holds
// these scripts against the pinned tree.
import { Dex, toID } from '@pkmn/dex'

import type { Effect } from '../../script/types'
import { mechanicGap } from '../fallbacks'
import { timeToDynamax } from '../text/phrases-dynamax'
import type { Context, EventOf } from './context'

const DYNAMAX = Dex.conditions.get('Dynamax').id

/** What the log writes beside a Dynamax's start for a Gigantamax. */
const GIGANTAMAX_DETAIL = 'Gmax'

/** Whether `effect` is the Dynamax itself, by @pkmn's condition id. */
const isDynamax = (effect: Effect) => effect.kind === undefined && toID(effect.name) === DYNAMAX

/** A Dynamax's start: the empty text box and the line before the growth; false for any other. */
export function dynamaxStart(event: EventOf<'effectStart'>, ctx: Context): boolean {
  if (!isDynamax(event.effect)) return false
  const gigantamax = event.detail === GIGANTAMAX_DETAIL
  ctx.emit(event.line, { op: 'flushTextBox' })
  ctx.print(event.line, timeToDynamax(gigantamax))
  ctx.note(event.line, mechanicGap(gigantamax ? 'Gigantamax' : event.effect.name, 'starting'))
  return true
}

/** A Dynamax's end: the empty text box and no line; false for any other effect. */
export function dynamaxEnd(event: EventOf<'effectEnd'>, ctx: Context): boolean {
  if (!isDynamax(event.effect)) return false
  ctx.emit(event.line, { op: 'flushTextBox' })
  ctx.note(event.line, mechanicGap(event.effect.name, 'ending'))
  return true
}

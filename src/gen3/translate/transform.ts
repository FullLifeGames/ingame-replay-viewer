// Transform (plan §6). The move says the species its user turned into after its animation
// (`BattleScript_EffectTransform`). Imposter plays the same animation inside its holder's pop-up
// and says its own line, which names the Pokémon copied (`BattleScript_ImposterActivates`, #171);
// the log has no move line for it, so its transform plays the MOVE. The ROM's MOVE op for
// Transform gives the copy the personality and shininess of the target's party mon, as
// `Cmd_transformdataexecution` does, so the copy draws the target's colours and Spinda's spots
// from the team table. A Gigantamax target has its own species for that MOVE (`gigantamax.ts`).
import { toID } from '@pkmn/dex'

import { transformed } from '../text/phrases-effects'
import { imposterTransformed } from '../text/phrases-abilities'
import type { Context, EventOf } from './context'
import { asItsOwn } from './gigantamax'
import { playMove } from './moves'

const IMPOSTER = 'imposter'

/** The move whose animation Imposter plays. */
const TRANSFORM = 'Transform'

export function transform(event: EventOf<'transform'>, ctx: Context): void {
  const { who, into, line, cause } = event
  if (cause?.kind === 'ability' && toID(cause.name) === IMPOSTER) {
    asItsOwn(into, line, ctx, () => {
      playMove({ line, user: who, move: TRANSFORM }, into, 0, ctx)
    })
    ctx.print(line, imposterTransformed(ctx.mon(who), ctx.mon(into)))
    return
  }
  ctx.print(line, transformed(ctx.mon(who), ctx.revealed(into).species))
}

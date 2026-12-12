// Infatuation's hearts and its two causes beside Attract (#146, #197). The hearts play on the one in
// love (`volatileanimation BS_ATTACKER, VOLATILE_INFATUATION`): after Attract's line each turn
// (`BattleScript_MoveUsedIsInLove`), inside Cute Charm's pop-up before its line
// (`BattleScript_CuteCharmActivates`) and before G-Max Cuddle's line, once for each foe
// (`BattleScript_EffectInfatuateSide`). The move Attract's animation shows hearts of its own, and
// its script plays no more.
//
// A Destiny Knot plays its own scene after either of those (`BattleScript_TryDestinyKnotAttacker`,
// `BattleScript_TryDestinyKnotTarget`): the item's pop-up on the move's user, the held item
// animation on the holder, the line with the one in love as B_DEF, then the hearts on that one.
import { toID } from '@pkmn/dex'

import type { PokemonRef } from '../../script/types'
import { destinyKnotActivated } from '../text/phrases-items'
import type { Context, EventOf } from './context'
import { itemPopUp } from './items'
import { moveInHand } from './move-events'

const ATTRACT = 'attract'
const DESTINY_KNOT = 'destinyknot'
const CUDDLE = 'gmaxcuddle'

export const isAttract = ({ effect }: { readonly effect: { readonly name: string } }) =>
  toID(effect.name) === ATTRACT

/** The hearts on the one in love. */
export function hearts(who: PokemonRef, line: number, ctx: Context): void {
  ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim: 'infatuation' })
}

/** Plays a Destiny Knot's scene for an Attract that `holder`'s item started on `who`. */
function destinyKnot(event: EventOf<'effectStart'>, holder: PokemonRef, ctx: Context): void {
  const { who, line } = event
  const item = event.cause?.name ?? 'Destiny Knot'
  const user = moveInHand(ctx.script, ctx.at)?.user ?? holder
  itemPopUp(user, item, line, ctx)
  ctx.emit(line, { op: 'anim', side: ctx.positionOf(holder), anim: 'heldItemEffect' })
  ctx.print(line, destinyKnotActivated(ctx.mon(who), item))
  hearts(who, line, ctx)
}

/** Whether the Attract's start is a Destiny Knot's. */
const fromKnot = ({ cause, source }: EventOf<'effectStart'>) =>
  cause?.kind === 'item' && toID(cause.name) === DESTINY_KNOT && source !== undefined

/** Whether hearts come before the Attract's line: Cute Charm's, and G-Max Cuddle's with no cause. */
function heartsFirst({ cause }: EventOf<'effectStart'>, ctx: Context): boolean {
  if (cause !== undefined) return cause.kind === 'ability'
  return toID(moveInHand(ctx.script, ctx.at)?.move ?? '') === CUDDLE
}

/**
 * Plays what an Attract's start adds before its line, and says whether it played the whole scene:
 * a Destiny Knot's, or the hearts of Cute Charm and G-Max Cuddle, whose line follows.
 */
export function infatuated(event: EventOf<'effectStart'>, ctx: Context): boolean {
  if (!isAttract(event)) return false
  if (fromKnot(event) && event.source !== undefined) {
    destinyKnot(event, event.source, ctx)
    return true
  }
  if (heartsFirst(event, ctx)) hearts(event.who, event.line, ctx)
  return false
}

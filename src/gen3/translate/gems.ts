// A Gem that strengthens a move (#203): the pop-up of the item, the held item animation, its line,
// then the item is gone (`BattleScript_GemActivates`). `CancelerDamageCalc` runs it after the targets
// the move does not hit and before the berries that weaken the hit, and before the move's own
// animation. Showdown logs the item after the move line, so a move at one target plays it ahead of
// the MOVE; a spread move has it among the events before its animation (spread-order.ts).
import type { ScriptEvent } from '../../script/events'
import type { PokemonRef } from '../../script/types'
import { gemActivated, isGem } from '../text/phrases-items'
import { type Context, type EventOf, sameMon } from './context'
import { itemEnd, itemPopUp } from './items'

/** The end of a Gem: its cause is the Gem itself (`[from] gem`). */
const isGemEnd = (event: ScriptEvent): event is EventOf<'itemEnd'> =>
  event.kind === 'itemEnd' && isGem(event.cause)

/** Plays the Gem's activation at its place: pop-up, animation, line, the item gone. */
function playGem({ who, item, line }: EventOf<'itemEnd'>, ctx: Context): void {
  const shown = itemPopUp({ who, name: item, line, flush: false }, ctx)
  ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim: 'heldItemEffect' })
  ctx.print(line, gemActivated(ctx.mon(who), item))
  if (shown) {
    ctx.emit(line, { op: 'item', side: ctx.slotPositionOf(who), slot: who.index, item: 0 })
  }
}

/** The handler of an item gone: a Gem plays its activation, unless it played ahead; any other as before. */
export function itemEndOrGem(event: EventOf<'itemEnd'>, ctx: Context): void {
  if (!isGemEnd(event)) itemEnd(event, ctx)
  else if (!ctx.playedAhead.has(event)) playGem(event, ctx)
}

/** Before the animation of a move at one target, among its `events`: the Gem of its user. */
export function playGemsAhead(
  user: PokemonRef,
  events: readonly ScriptEvent[],
  ctx: Context,
): void {
  for (const event of events) {
    if (!isGemEnd(event) || !sameMon(event.who, user)) continue
    ctx.playedAhead.add(event)
    playGem(event, ctx)
  }
}

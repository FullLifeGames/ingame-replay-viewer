// A Dynamax's start and end as the pinned game plays them (#135, plan D3 to D5; #136, D4 and D8).
// The start: `ActivateDynamax` (src/battle_dynamax.c) runs `BattleScript_DynamaxBegins`, which
// empties the text box (`flushtextbox`) and says STRINGID_TIMETODYNAMAX, or
// STRINGID_TIMETOGIGANTAMAX where `jumpifcangigantamax` takes it and waits B_WAIT_TIME_MED after
// it (PRINT_WAIT med, #146), before the return to the ball,
// the switch-in and `B_ANIM_DYNAMAX_GROWTH`; DYNAMAX plays those three. Its line that names the
// Pokémon waits on B_SHOW_DYNAMAX_MESSAGE, which `include/config/battle.h` sets FALSE, so the start
// names no Pokémon. A Gigantamax takes its form around the two ops (`gigantamax.ts`, #259). The
// end: `HandleEndTurnDynamax` (src/battle_end_turn.c) runs `BattleScript_DynamaxEnds` after the
// third turn, which empties the text box and plays `B_ANIM_FORM_CHANGE` with no line; DYNAMAX_END
// plays the form change. `undodynamax` (`BS_UndoDynamax`) runs `BattleScript_DynamaxEnds_Ret`,
// which pauses after it, from `BattleScript_DoSwitchOut` after "come back!" and from
// `BattleScript_FaintBattler` before the faint. The log writes that end before the switch line and
// none at a faint, so the withdraw and the faint play it. `scripts/gen3-dynamax.test.ts` holds
// these scripts against the pinned tree.
import { Dex, toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Effect, PlacedRef, PokemonRef } from '../../script/types'
import { timeToDynamax } from '../text/phrases-dynamax'
import { type Context, type EventOf, sameMon } from './context'
import { gigantamaxEnd, gigantamaxStart } from './gigantamax'
import { LINE_WAITS } from './line-wait'
import { changesMax, isSilentHeal, newMax, newMaxAhead } from './max-hp'

const DYNAMAX = Dex.conditions.get('Dynamax').id

/** What the log writes beside a Dynamax's start for a Gigantamax. */
const GIGANTAMAX_DETAIL = 'Gmax'

/** Whether `effect` is the Dynamax itself, by @pkmn's condition id. */
const isDynamax = (effect: Effect) => effect.kind === undefined && toID(effect.name) === DYNAMAX

type EndEvent = EventOf<'effectEnd'>

/** Whether `event` starts or ends a Dynamax of `who`. */
const dynamaxOf = (event: ScriptEvent | undefined, who: PokemonRef) =>
  (event?.kind === 'effectStart' || event?.kind === 'effectEnd') &&
  isDynamax(event.effect) &&
  sameMon(event.who, who)

/** Whether `event` ends a Dynamax of `who`. */
const endsDynamax = (event: ScriptEvent | undefined, who: PokemonRef): event is EndEvent =>
  event?.kind === 'effectEnd' && dynamaxOf(event, who)

/** The event `offset` places from the one in hand, over a silent heal of `who` in between. */
function pastHeal(offset: -1 | 1, who: PokemonRef, ctx: Context): ScriptEvent | undefined {
  const next = ctx.near(offset)
  return isSilentHeal(next, who) ? ctx.near(2 * offset) : next
}

/**
 * Whether the heal in hand belongs to a Dynamax's end that waits for its switch: the usual maximum
 * comes with that end (`dynamaxOverOnSwitch`), where an end that has played has written it.
 */
export const waitsForSwitch = ({ who, hp }: EventOf<'heal'>, ctx: Context): boolean =>
  changesMax(who, hp, ctx) && endsDynamax(ctx.near(-1), who)

/**
 * `BattleScript_DynamaxEnds_Ret` on the side of `who`: the end with its pause, at `line`, on the
 * maximum HP that `usual` writes. The pause holds back no pop-up, so it leads by none.
 */
function endWithPause(who: PlacedRef, line: number, ctx: Context, usual: () => void): void {
  ctx.emit(line, { op: 'flushTextBox' })
  gigantamaxEnd(who, line, ctx)
  usual()
  ctx.emit(line, { op: 'dynamaxEnd', side: ctx.positionOf(who) })
  ctx.emit(line, { op: 'pause', wait: 'short', lead: 0 })
}

/** A Dynamax's start: the empty text box, the line and the growth; false for any other. */
export function dynamaxStart(event: EventOf<'effectStart'>, ctx: Context): boolean {
  if (!isDynamax(event.effect)) return false
  const gigantamax = event.detail === GIGANTAMAX_DETAIL
  ctx.emit(event.line, { op: 'flushTextBox' })
  const after = gigantamax ? LINE_WAITS.timeToGigantamax : LINE_WAITS.timeToDynamax
  ctx.print(event.line, timeToDynamax(gigantamax), after)
  const side = ctx.positionOf(event.who)
  ctx.held.keepUsual(side)
  if (gigantamax) gigantamaxStart(event.who, event.line, ctx)
  newMaxAhead(event.who, ctx)
  ctx.emit(event.line, { op: 'dynamax', side })
  return true
}

/**
 * A Dynamax's end: the empty text box and the end with no line; false for any other effect. An end
 * before its side's switch waits for the withdraw.
 */
export function dynamaxEnd(event: EndEvent, ctx: Context): boolean {
  if (!isDynamax(event.effect)) return false
  const next = pastHeal(1, event.who, ctx)
  if (next?.kind === 'switchIn' && sameMon(next.replaces, event.who)) return true
  ctx.emit(event.line, { op: 'flushTextBox' })
  gigantamaxEnd(event.who, event.line, ctx)
  newMaxAhead(event.who, ctx)
  ctx.emit(event.line, { op: 'dynamaxEnd', side: ctx.positionOf(event.who) })
  return true
}

/** After "come back!" for `who`: the end of its Dynamax that waited, at the end's own line. */
export function dynamaxOverOnSwitch(who: PokemonRef, ctx: Context): void {
  const end = pastHeal(-1, who, ctx)
  if (!endsDynamax(end, who)) return
  const heal = ctx.near(-1)
  endWithPause(who, end.line, ctx, () => {
    if (isSilentHeal(heal, who)) newMax(heal, ctx)
  })
}

/**
 * Whether `who` is under a Dynamax: its last start or end since its switch-in is a start. Before a
 * disguise ended, the log wrote its lines under the name it wore.
 */
function dynamaxed(who: PokemonRef, ctx: Context): boolean {
  let named = who
  for (const earlier of ctx.script.events.slice(0, ctx.at).toReversed()) {
    if (dynamaxOf(earlier, named)) return earlier.kind === 'effectStart'
    if (earlier.kind === 'switchIn' && sameMon(earlier.who, named)) return false
    if (earlier.kind === 'replace' && sameMon(earlier.who, named)) named = earlier.replaces
  }
  return false
}

/** Before the faint of `who`: the end of its Dynamax, which the log does not write. */
export function dynamaxOverOnFaint(who: PokemonRef, line: number, ctx: Context): void {
  if (!dynamaxed(who, ctx)) return
  const max = ctx.held.usualAt(ctx.positionOf(who))
  endWithPause(who, line, ctx, () => {
    if (max !== undefined) newMax({ who, line, hp: { max, hp: 0 } }, ctx)
  })
}

// The real HP on screen of a replay (#218) and of a live battle's near side (#258): the ROM keeps
// every HP within a maximum it holds, so each maximum the log changes goes ahead of the op that
// shows it, as MAX_HP. That op draws nothing. The redraw of DYNAMAX, DYNAMAX_END or FORM_CHANGE,
// or the next HP's bar, shows both numbers. A side on percentages keeps 100 and gets none, as a
// live battle's far side does.
//
// - An entry takes the maximum its own line logs, since a Pokémon can enter by the slot that a
//   disguised Zoroark played by.
// - A Dynamax and a form with more HP log it in the silent heal after their line, which
//   `newMaxAhead` finds. Showdown sends both lines before it asks the player again, so a live
//   battle has them in one part.
// - Any other HP line writes it right before its HP, unless a TOGETHER holds the HP (`moveBar`).
import type { ScriptEvent } from '../../script/events'
import { scaleHp } from '../../script/hp-scale'
import type { HpFraction, PlacedRef, PokemonRef } from '../../script/types'
import { type Context, type EventOf, sameMon } from './context'

type HpEvent = EventOf<'damage'> | EventOf<'heal'> | EventOf<'setHp'>

/** Where an HP of the log stands: the Pokémon, its HP and the line. */
type Logged = Pick<HpEvent, 'who' | 'hp' | 'line'>

/** Whether `hp` has another maximum than the ROM holds for `who`, on a side with real HP. */
export const changesMax = (who: PlacedRef, { max }: HpFraction, ctx: Context): boolean =>
  ctx.held.exact[who.side] && ctx.hpScale(who) !== max

/** MAX_HP with the numbers of `hp`, where they bring a new maximum. */
export function newMax({ who, hp, line }: Logged, ctx: Context): void {
  if (!changesMax(who, hp, ctx)) return
  const side = ctx.slotPositionOf(who)
  ctx.emit(line, { op: 'maxHp', side, slot: who.index, maxHp: hp.max, hp: hp.hp })
}

/** Whether `event` is the silent heal of `who` that Showdown writes after a change of its maximum. */
export const isSilentHeal = (
  event: ScriptEvent | undefined,
  who: PokemonRef,
): event is EventOf<'heal'> =>
  event?.kind === 'heal' && event.silent === true && sameMon(event.who, who)

/**
 * The maximum that the change of `who` in hand brings: the silent heal right after it, past the
 * form change that a Terastallization plays ahead.
 */
export function newMaxAhead(who: PokemonRef, ctx: Context): void {
  const heal = ctx.script.events
    .slice(ctx.at + 1)
    .find((event) => event.kind !== 'formChange' || !sameMon(event.who, who))
  if (isSilentHeal(heal, who)) newMax(heal, ctx)
}

/** The Pokémon of an entry comes in at its position, on the maximum its line logs, and under the
 * disguise that the line shows: DISGUISE holds for the entry right behind it (#258). */
export function bringIn(op: 'sendOut' | 'switchIn', event: EventOf<'switchIn'>, ctx: Context) {
  const { who, line, status = 'none' } = event
  newMax(event, ctx)
  const hp = scaleHp(event.hp, ctx.hpScale(who))
  const side = ctx.positionOf(who)
  const copied = ctx.posesAs(who)
  if (copied !== undefined) ctx.emit(line, { op: 'disguise', side, slot: copied })
  ctx.emit(line, { op, side, slot: who.index, hp, status })
}

/** HP on the maximum the ROM holds: a TOGETHER plays HPs alone, so no MAX_HP may stand between. */
export function moveBar({ who, line, hp }: HpEvent, ctx: Context): void {
  ctx.emit(line, { op: 'hp', side: ctx.positionOf(who), hp: scaleHp(hp, ctx.hpScale(who)) })
}

/** HP, after a new maximum on which the bar stands where it stood. */
export function bar(event: HpEvent, ctx: Context): void {
  const { who, hp, line } = event
  const { maxHp, hp: left } = ctx.held.numbersAt(ctx.positionOf(who), who.index)
  newMax({ who, line, hp: { max: hp.max, hp: scaleHp({ hp: left, max: maxHp }, hp.max) } }, ctx)
  moveBar(event, ctx)
}

// Switches and faints (plan §6), in the order of the expansion's scripts: a switch calls the old
// Pokémon back and sends the new one; Roar (`BattleScript_RoarSuccessSwitch`) and Baton Pass
// (`BattleScript_EffectBatonPass`) return it without a word; a faint plays before its line.
// Destiny Bond's attacker hears the held line and drains its bar before it faints; a target that
// a multi-hit move's last hit knocks out hears the move's last lines after its own. Illusion's end
// swaps the real Pokémon in without a word; the `-end` after it says the game's line. Neutralizing
// Gas's end comes after the withdraw and before the faint (`gas.ts`); a Dynamax's end comes after
// "come back!", before the withdraw, and before the faint (`dynamax.ts`).
import { illusionGap } from '../fallbacks'
import { fainted } from '../text/phrases'
import { draggedOut, sentOut, withdrawn } from '../text/phrases-field'
import type { PokemonRef } from '../../script/types'
import type { Instruction } from '../stream/instructions'
import type { Context, EventOf } from './context'
import { dynamaxOverOnFaint, dynamaxOverOnSwitch } from './dynamax'
import { pursuedBefore, takeDown } from './effects'
import { gasOverOnFaint, gasOverOnSwitch } from './gas'
import { afterFaint } from './hits'
import { ejectedBefore } from './items'
import { endIntro, isLead } from './intro'
import { scaleHp } from '../../script/hp-scale'

type SwitchInEvent = EventOf<'switchIn'>

export function switchIn(event: SwitchInEvent, ctx: Context): void {
  // The leads wait for the intro's end, which any later switch-in brings.
  if (ctx.leads !== undefined && isLead(event, ctx.leads)) {
    ctx.leads[event.who.side].push(event)
    return
  }
  endIntro(ctx)
  withdraw(event, ctx)
  const { who, line } = event
  const entering = enter(event, ctx)
  if (event.dragged) {
    ctx.emit(line, entering)
    ctx.print(line, draggedOut(ctx.mon(who)))
  } else {
    ctx.print(line, sentOut(ctx.mon(who), ctx.player(who.side).text))
    ctx.emit(line, entering)
  }
}

/** The Pokémon of `event` takes its position, where the SWITCH_IN given back brings it in. */
function enter(event: SwitchInEvent | EventOf<'replace'>, ctx: Context): Instruction {
  const { who, line } = event
  const status = event.status ?? 'none'
  ctx.enter(who, line)
  const side = ctx.positionOf(who)
  return { op: 'switchIn', side, slot: who.index, hp: scaleHp(event.hp), status }
}

/**
 * Illusion's end (#98, D5): the disguise goes back and the real Pokémon comes in at the disguise's
 * HP and status, with neither switch line. The game morphs the sprite in place instead.
 */
export function replace(event: EventOf<'replace'>, ctx: Context): void {
  const { replaces, line } = event
  ctx.emit(line, { op: 'withdraw', side: ctx.positionOf(replaces) })
  ctx.emit(line, enter(event, ctx))
  ctx.note(line, illusionGap())
}

/**
 * The Pokémon a switch replaces goes back; only a switch of the trainer's own choice says so,
 * and not again after a Pursuit's activation said it, nor after an item switched it out.
 */
function withdraw({ replaces, dragged, cause, line }: SwitchInEvent, ctx: Context): void {
  if (replaces === undefined) return
  const side = ctx.positionOf(replaces)
  if (!dragged && cause === undefined && !calledBack(replaces, ctx)) {
    ctx.print(line, withdrawn(ctx.mon(replaces), ctx.player(replaces.side).text))
  }
  dynamaxOverOnSwitch(replaces, ctx)
  ctx.emit(line, { op: 'withdraw', side })
  gasOverOnSwitch(replaces, ctx)
}

/** Whether `who` went back before its switch: a Pursuit's line, or its item's (`ejectedBefore`). */
const calledBack = (who: PokemonRef, ctx: Context) =>
  pursuedBefore(who, ctx) || ejectedBefore(who, ctx)

export function faint({ who, line }: EventOf<'faint'>, ctx: Context): void {
  takeDown(who, line, ctx)
  gasOverOnFaint(who, ctx)
  dynamaxOverOnFaint(who, line, ctx)
  const side = ctx.positionOf(who)
  ctx.emit(line, { op: 'faint', side })
  ctx.print(line, fainted(ctx.mon(who)))
  afterFaint(who, ctx)
  ctx.active.leave(side)
}

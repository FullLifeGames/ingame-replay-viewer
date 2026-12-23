// Neutralizing Gas's end in the game's order (#127, D6). On a switch the game says "come back" and
// returns the holder to its ball (`BattleScript_ActionSwitch`, `BattleScript_DoSwitchOut`) before
// `switchoutabilities` runs `BattleScript_NeutralizingGasExits` (`Cmd_switchoutabilities`); the
// log puts the end before the switch, so the withdraw says it. On a faint `Cmd_tryfaintmon` runs
// the gas script before `BattleScript_FaintBattler`; the log puts the end after the faint, so the
// faint says it first. Each line keeps the log line it came from.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PokemonRef } from '../../script/types'
import { effectEnded } from '../text/phrases-effect-ends'
import { type Context, type EventOf, sameMon } from './context'

const NEUTRALIZING_GAS = 'neutralizinggas'

type EndEvent = EventOf<'effectEnd'>

/** Whether `event` is the end of the gas of `who`, said aloud. */
function gasEnds(event: ScriptEvent | undefined, who: PokemonRef): event is EndEvent {
  if (event?.kind !== 'effectEnd' || event.silent) return false
  const { effect } = event
  return (
    effect.kind === 'ability' && toID(effect.name) === NEUTRALIZING_GAS && sameMon(event.who, who)
  )
}

/** Whether `event`, a switch, replaces `who`. */
const replacesMon = (event: ScriptEvent | undefined, who: PokemonRef) =>
  event?.kind === 'switchIn' && sameMon(event.replaces, who)

/**
 * The end of `who`'s gas after its faint, within the ends that Showdown writes after the faint
 * (`faintMessages`); the look stops at any other event.
 */
function endAfterFaint(at: number, who: PokemonRef, ctx: Context): EndEvent | undefined {
  for (const later of ctx.script.events.slice(at + 1)) {
    if (later.kind !== 'effectEnd') return undefined
    if (gasEnds(later, who)) return later
  }
  return undefined
}

/** The faint before the ends in hand, if only ends stand between. */
function faintBefore(ctx: Context): PokemonRef | undefined {
  for (const earlier of ctx.script.events.slice(0, ctx.at).toReversed()) {
    if (earlier.kind === 'faint') return earlier.who
    if (earlier.kind !== 'effectEnd') return undefined
  }
  return undefined
}

/** Whether the gas end in hand waits: for the withdraw of the switch after it, or said already. */
export function gasWaits(event: EndEvent, ctx: Context): boolean {
  if (!gasEnds(event, event.who)) return false
  if (replacesMon(ctx.near(1), event.who)) return true
  return sameMon(faintBefore(ctx), event.who)
}

/** After the withdraw of `who`: the end of its gas just before the switch. */
export function gasOverOnSwitch(who: PokemonRef, ctx: Context): void {
  const end = ctx.near(-1)
  if (gasEnds(end, who)) ctx.print(end.line, effectEnded(ctx.mon(who), end.effect))
}

/** Before the faint of `who`: the end of its gas that the log writes after it. */
export function gasOverOnFaint(who: PokemonRef, ctx: Context): void {
  const end = endAfterFaint(ctx.at, who, ctx)
  if (end !== undefined) ctx.print(end.line, effectEnded(ctx.mon(who), end.effect))
}

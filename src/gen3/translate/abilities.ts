// Abilities (plan §6): the expansion draws an ability's pop-up (`BattleScript_AbilityPopUp`), plays
// what the ability does and takes the pop-up down. An event an ability caused runs inside its
// holder's pop-up; an `-ability` line shows the pop-up with its line, if it has one, and keeps it up
// over the stat changes it causes right after it (`BattleScript_IntimidateActivates`). An ability
// that takes the place of another says so inside its pop-up where the game does (Mummy). Trace
// shows its own pop-up and says what it took (`BattleScript_TraceActivates`). An ability that acts
// with a line of its own as its terrain or weather is up already says it in its pop-up (#171). A
// pop-up whose script pauses before it in the expansion gets a PAUSE of that wait and lead first
// (#134, #172, `pop-up-wait.ts`). An ability the expansion lacks is text without a pop-up (plan §4).
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Effect, PokemonRef } from '../../script/types'
import { abilityOf } from '../tables/lookup'
import { abilityActed } from '../text/phrases-abilities'
import {
  abilityAcquired,
  abilityAsText,
  abilityShown,
  abilityTraced,
  isFrisk,
} from '../text/phrases-items'
import { abilityScript } from './ability-scripts'
import type { Context, EventOf, PopUp } from './context'
import { leadsPopUp } from './form-scenes'
import { changesAsItLeaves } from './lasting-forms'
import { paradoxActivate } from './paradox'
import { pauseBefore } from './pop-up-wait'
import { primalKeepsAbility } from './primal-weather'

/** Trace's id: its `-ability` line names the ability taken and the Pokémon traced by `[of]`. */
const TRACE = 'trace'

/** The kinds an `-ability` line's pop-up stays up over. */
const UNDER_POP_UP = new Set<ScriptEvent['kind']>(['statChange', 'statLimit', 'fail'])

/** Opens the pop-up of `name` on `holder` for `event`, after the pause its script makes. */
export function showPopUp(
  ctx: Context,
  event: ScriptEvent,
  holder: PokemonRef,
  name: string,
): PopUp | undefined {
  const { line } = event
  const found = abilityOf(name)
  ctx.note(line, found.fallback)
  if (found.fallback !== undefined) return undefined
  const pause = pauseBefore(event, name)
  if (pause !== undefined) ctx.emit(line, { op: 'pause', ...pause })
  const up = { line, side: ctx.positionOf(holder), ability: found.number }
  ctx.emit(line, { op: 'ability', side: up.side, ability: up.ability, show: true })
  return up
}

export function hidePopUp(ctx: Context, { line, side, ability }: PopUp): void {
  ctx.emit(line, { op: 'ability', side, ability, show: false })
}

export function ability(event: EventOf<'ability'>, ctx: Context): void {
  const { who, line } = event
  if (saidByItsScript(event, ctx)) return
  const up = showPopUp(ctx, event, who, event.ability)
  const shown = event.replaces === undefined ? abilityShown : abilityAcquired
  const text = shown(ctx.mon(who), event.ability)
  if (up === undefined) {
    ctx.print(line, text ?? abilityAsText(ctx.mon(who), event.ability))
    return
  }
  if (text !== undefined) ctx.print(line, text)
  const next = ctx.near(1)
  if (next !== undefined && UNDER_POP_UP.has(next.kind)) ctx.popUp = up
  else hidePopUp(ctx, up)
}

/** Plays an `-ability` line that another script tells, Trace's or a primal weather's refusal. */
function saidByItsScript(event: EventOf<'ability'>, ctx: Context): boolean {
  const { cause, source } = event
  if (cause !== undefined && source !== undefined && toID(cause.name) === TRACE) {
    traced(event, cause.name, source, ctx)
    return true
  }
  if (event.fail === true) keptOut(event, ctx)
  return event.fail === true
}

/** A primal weather keeps out the weather of the ability, which says so inside its pop-up (#227). */
function keptOut(event: EventOf<'ability'>, ctx: Context): void {
  const up = showPopUp(ctx, event, event.who, event.ability)
  primalKeepsAbility(event, ctx)
  if (up !== undefined) hidePopUp(ctx, up)
}

/**
 * Trace, `name`, took the ability of `source`: the pop-up names the holder's own ability around
 * its line (`showabilitypopup`); `settracedability` gives it the ability taken after both.
 */
function traced(event: EventOf<'ability'>, name: string, source: PokemonRef, ctx: Context): void {
  const up = showPopUp(ctx, event, event.who, name)
  ctx.print(event.line, abilityTraced(ctx.mon(source), event.ability))
  if (up !== undefined) hidePopUp(ctx, up)
}

/**
 * An activation of an ability whose script says its own: a line (Hadron Engine in its terrain,
 * Orichalcum Pulse in its sun) after the pop-up and its script's pause, or one of
 * `ability-scripts.ts`; false for any other.
 */
export function abilityActivate(event: EventOf<'effectActivate'>, ctx: Context): boolean {
  const { who, effect, line } = event
  if (effect.kind !== 'ability' || who === undefined) return false
  if (paradoxActivate(event, ctx) || abilityScript(event, ctx)) return true
  const text = abilityActed(ctx.mon(who), effect.name)
  if (text === undefined) return false
  const up = showPopUp(ctx, event, who, effect.name)
  ctx.print(line, text)
  if (up !== undefined) hidePopUp(ctx, up)
  return true
}

/** Takes an `-ability` line's pop-up down before an event it does not stay up over. */
export function closePopUp(event: ScriptEvent | undefined, ctx: Context): void {
  const up = ctx.popUp
  if (up === undefined || (event !== undefined && UNDER_POP_UP.has(event.kind))) return
  ctx.popUp = undefined
  hidePopUp(ctx, up)
}

interface Cause {
  readonly effect: Effect | undefined
  readonly holder: PokemonRef | undefined
}

const NO_CAUSE: Cause = { effect: undefined, holder: undefined }

/** `silent` is present only where a line has `[silent]`. */
const isSilent = (event: ScriptEvent) => 'silent' in event

/**
 * The ability's holder: the healed Pokémon for a heal and the one that gets an item (Magician), but
 * for Frisk; else the one of `[of]` or the one hit.
 */
function holderOf(event: ScriptEvent): PokemonRef | undefined {
  const who = 'who' in event ? event.who : undefined
  if (event.kind === 'heal') return who
  if (event.kind === 'item' && !isFrisk(event.cause)) return who
  return ('source' in event ? event.source : undefined) ?? who
}

/** The effect behind an event and its holder; a silent event shows no pop-up. */
function causeOf(event: ScriptEvent): Cause {
  if (event.kind === 'cant') return { effect: event.reason, holder: event.who }
  if (!('cause' in event) || event.kind === 'ability' || isSilent(event)) return NO_CAUSE
  return { effect: event.cause, holder: holderOf(event) }
}

/**
 * Runs `handle` inside the pop-up of the ability that caused `event`, if one did. A lasting form
 * change as its Pokémon leaves shows none: the game changes it at the switch-out with no script.
 */
export function inCausePopUp(event: ScriptEvent, ctx: Context, handle: () => void): void {
  const { effect, holder } = causeOf(event)
  leadsPopUp(event, ctx)
  const shows = effect?.kind === 'ability' && holder !== undefined && !changesAsItLeaves(event, ctx)
  const up = shows ? showPopUp(ctx, event, holder, effect.name) : undefined
  handle()
  if (up !== undefined) hidePopUp(ctx, up)
}

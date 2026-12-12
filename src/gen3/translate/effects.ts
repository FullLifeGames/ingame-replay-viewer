// Effects on one Pokémon (plan §6). Substitute is the one the stream holds (VOLATILE): it starts,
// moves the bar by its HP cost and says so; a hit on it plays the hit and says the substitute took
// the damage (`CancelerHealthBarUpdate`); a hit that breaks it then fades it
// (`BattleScript_SubstituteFade`) before the critical hit and effectiveness lines. Other effects
// are a line each; a silent one the stream has no state for is a mechanic fallback. The log puts
// Destiny Bond's line before both faints; the game says it after the holder's faint, then drains
// the attacker's bar (`BattleScript_DestinyBondTakesLife`), so the line waits for that faint. A
// perish count at 0 drains the bar after its line (`BattleScript_PerishSongTakesLife`). Pursuit's
// activation calls its target back (`PURSUIT`). Poltergeist names its item before the attack's
// animation (`BattleScript_PoltergeistMessage`, #171). An ability that acts with a line of its own
// shows its pop-up (`abilities.ts`). A Dynamax's start and end take their own path
// (`dynamax.ts`), Transform its own (`transform.ts`). Attract's hearts play on the one in love
// (#146).
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Effect, PokemonRef } from '../../script/types'
import { mechanicGap } from '../fallbacks'
import type { Anim, Volatile } from '../stream/instructions'
import {
  celebrated,
  copiedStats,
  effectActivated,
  effectEnded,
  effectStarted,
} from '../text/phrases-effects'
import { withdrawn } from '../text/phrases-field'
import { fatigueConfused, itemEndedConfusion } from '../text/phrases-status'
import {
  blocked,
  singleMove as untilNextMove,
  singleTurn as lastsTheTurn,
} from '../text/phrases-turn'
import { abilityActivate } from './abilities'
import { type Context, type EventOf, type PrintText, sameMon } from './context'
import { isFutureMove } from './anim-turn'
import { dynamaxEnd, dynamaxStart } from './dynamax'
import { futureHit } from './future'
import { gasWaits } from './gas'
import { hit, hitLines } from './hits'
import { bar, drain, isSubstituteCost } from './hp'
import { eatenForConfusion, endsConfusion, itemActed } from './items'
import { leadsIntoForm } from './lasting-forms'

const VOLATILES: Partial<Readonly<Record<string, Volatile>>> = { substitute: 'substitute' }

/**
 * Starts the expansion shows as the move alone: Bide's first turn plays its animation and says
 * nothing (`BattleScript_SetUpBide`); its later turns say their lines.
 */
const SILENT_STARTS: ReadonlySet<string> = new Set(['bide'])

/**
 * Activations the game shows nothing for: Mimicry's as its terrain ends, since
 * `TryToRevertMimicryAndFlags` gives the holder its types back with no message
 * (`scripts/gen3-text-sets.test.ts` reads that function).
 */
const SILENT_ACTS: ReadonlySet<string> = new Set(['mimicry'])

const DESTINY_BOND = 'destinybond'
const ATTRACT = 'attract'
const PERISH_ZERO = 'perish0'

/**
 * Pursuit on a Pokémon that switches out: the game says "X, come back!" (`STRINGID_RETURNMON`,
 * `BattleScript_ActionSwitch`) before `jumpifnopursuitswitchdmg` hands the turn to the Pursuit;
 * a target that lives switches by `BattleScript_DoSwitchOut` (`MoveEndPursuitNextAction`), which
 * returns it to its ball with no line. The log puts the activation before the Pursuit's move
 * line, so the activation says the line and the switch after it none (`pursuedBefore`).
 */
const PURSUIT = 'pursuit'

/**
 * Celebrate says "Congratulations" after its animation (`BattleScript_EffectCelebrate`), with the
 * near player's name whichever side celebrates (#131, plan D13).
 */
const CELEBRATE = 'celebrate'

/** Poltergeist's activation, which names its item before the attack (`sayAhead`). */
const POLTERGEIST = 'poltergeist'

const SINGLE_TURN_ANIM: Partial<Readonly<Record<string, Anim>>> = {
  focuspunch: 'focusPunchSetup',
}

export function effectStart(event: EventOf<'effectStart'>, ctx: Context): void {
  if (ctx.playedAhead.has(event) || dynamaxStart(event, ctx)) return
  const { who, effect, line } = event
  const volatile = VOLATILES[toID(effect.name)]
  if (volatile !== undefined) {
    ctx.emit(line, { op: 'volatile', side: ctx.positionOf(who), volatile, on: true })
  }
  const cost = ctx.near(1)
  if (cost?.kind === 'damage' && isSubstituteCost(event, cost)) bar(cost, ctx)
  const silent = event.silent ?? SILENT_STARTS.has(toID(effect.name))
  if (!silent) startLine(event, ctx)
  else if (volatile === undefined) ctx.note(line, mechanicGap(effect.name, 'start'))
}

const isAttract = ({ effect }: { readonly effect: Effect }) => toID(effect.name) === ATTRACT

/**
 * Attract's hearts on the one in love (`volatileanimation BS_ATTACKER, VOLATILE_INFATUATION`, #146):
 * after its line each turn (`BattleScript_MoveUsedIsInLove`), and inside Cute Charm's pop-up before
 * its line (`BattleScript_CuteCharmActivates`). The move Attract's animation shows hearts of its
 * own, and its script plays no more.
 */
function hearts(who: PokemonRef, line: number, ctx: Context): void {
  ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim: 'infatuation' })
}

/**
 * The line of an effect that starts, after the hearts of an Attract an ability started; a perish
 * count at 0 then drains the bar.
 */
function startLine(event: EventOf<'effectStart'>, ctx: Context): void {
  const { who, effect, line } = event
  if (isAttract(event) && event.cause?.kind === 'ability') hearts(who, line, ctx)
  const source = event.source && ctx.mon(event.source)
  const { cause, detail } = event
  const mon = ctx.mon(who)
  const said = event.fatigue ? { text: fatigueConfused(mon) } : undefined
  ctx.print(line, said ?? effectStarted(mon, effect, { source, cause, detail }))
  if (toID(effect.name) === PERISH_ZERO) drain(who, line, ctx)
}

export function effectEnd(event: EventOf<'effectEnd'>, ctx: Context): void {
  const { who, effect, line } = event
  const volatile = VOLATILES[toID(effect.name)]
  if (volatile === 'substitute' && !event.silent) {
    substituteBreaks(event, ctx)
    return
  }
  if (gasWaits(event, ctx) || dynamaxEnd(event, ctx)) return
  if (!event.silent) ctx.print(line, endLine(event, ctx))
  if (!event.silent && isFutureMove(effect.name)) futureHit(event, ctx)
  if (volatile !== undefined) {
    ctx.emit(line, { op: 'volatile', side: ctx.positionOf(who), volatile, on: false })
  } else if (event.silent) {
    ctx.note(line, mechanicGap(effect.name, 'end'))
  }
}

/**
 * The line of an effect that ends. A berry eaten for confusion names itself
 * (STRINGID_PKMNSITEMSNAPPEDOUT, `BattleScript_BerryCureConfusionRet` and
 * `BattleScript_BerryCureStatusAndConfusionRet`).
 */
function endLine(event: EventOf<'effectEnd'>, ctx: Context): PrintText {
  const berry = eatenForConfusion(event.who, ctx)
  const mon = ctx.mon(event.who)
  if (berry !== undefined && endsConfusion(event, event.who)) return itemEndedConfusion(mon, berry)
  return effectEnded(mon, event.effect)
}

/** The hit that breaks a substitute: it takes the damage, fades, then the hit's lines follow. */
function substituteBreaks(event: EventOf<'effectEnd'>, ctx: Context): void {
  const { who, effect, line } = event
  const side = ctx.positionOf(who)
  hit(event, who, ctx)
  ctx.print(line, effectActivated(ctx.mon(who), effect))
  ctx.emit(line, { op: 'anim', side, anim: 'substituteFade' })
  ctx.print(line, effectEnded(ctx.mon(who), effect))
  ctx.emit(line, { op: 'volatile', side, volatile: 'substitute', on: false })
  hitLines(event, ctx)
}

/**
 * A substitute that takes a hit (`[damage]`) plays the hit first; an item that acts (a berry as it
 * is eaten, Quick Claw) says its own line, as do Pursuit and Celebrate; Mimicry's end says none;
 * any other effect is a line, which can name the Pokémon of `[of]` (Attract, Lock-On, Snatch).
 */
export function effectActivate(event: EventOf<'effectActivate'>, ctx: Context): void {
  const { who, effect, line } = event
  if (saidApart(event, ctx)) return
  if (who !== undefined && takesDown(event, ctx)) {
    ctx.takenDown = { ...event, who }
    return
  }
  if (event.damage && who !== undefined) hit(event, who, ctx)
  const source = sourceOf(event, ctx)
  const by = { source: source && ctx.mon(source), item: event.item }
  ctx.print(line, effectActivated(who && ctx.mon(who), effect, by))
  if (who !== undefined && isAttract(event)) hearts(who, line, ctx)
  hitLines(event, ctx)
}

/**
 * Whether the activation said its own line, or none: one said ahead, one a lasting form change
 * says (#171), an item's, Mimicry's end, Pursuit's "come back", Celebrate's and an ability's own.
 */
const saidApart = (event: EventOf<'effectActivate'>, ctx: Context) =>
  ctx.playedAhead.has(event) ||
  leadsIntoForm(ctx) ||
  itemActed(event, ctx) ||
  SILENT_ACTS.has(toID(event.effect.name)) ||
  pursuitCallsBack(event, ctx) ||
  celebrates(event, ctx) ||
  abilityActivate(event, ctx)

/**
 * Before a move's animation, among its `events`: Poltergeist's line, which the log puts after the
 * move line and the game says first (`CANCELER_PRE_ATTACK_MOVE_EFFECT`), as Fling's.
 */
export function sayAhead(events: readonly ScriptEvent[], ctx: Context): void {
  for (const event of events) {
    if (event.kind !== 'effectActivate' || toID(event.effect.name) !== POLTERGEIST) continue
    ctx.print(
      event.line,
      effectActivated(event.who && ctx.mon(event.who), event.effect, { item: event.item }),
    )
    ctx.playedAhead.add(event)
  }
}

/** Pursuit's activation, which says "come back" for its target (`PURSUIT`). */
function pursuitCallsBack({ who, effect, line }: EventOf<'effectActivate'>, ctx: Context): boolean {
  if (toID(effect.name) !== PURSUIT || who === undefined) return false
  ctx.print(line, withdrawn(ctx.mon(who), ctx.player(who.side).text))
  return true
}

/** Celebrate's activation, which congratulates the near player (`CELEBRATE`). */
function celebrates({ effect, line }: EventOf<'effectActivate'>, ctx: Context): boolean {
  if (toID(effect.name) !== CELEBRATE) return false
  ctx.print(line, celebrated(ctx.player('near').text))
  return true
}

/** The Pokémon that `who` fell in love with: its start names it, or the move before that does. */
function loveOf(who: PokemonRef, ctx: Context): PokemonRef | undefined {
  const told = ctx.script.events.slice(0, ctx.at)
  const at = told.findLastIndex(
    (event) => event.kind === 'effectStart' && isAttract(event) && sameMon(event.who, who),
  )
  const start = told[at]
  if (start?.kind !== 'effectStart') return undefined
  return start.source ?? told.slice(0, at).findLast((event) => event.kind === 'move')?.user
}

/**
 * The Pokémon of `[of]`. Attract's line each turn names the one its holder loves; with no `[of]`
 * that is the one it fell in love with, or the Pokémon out across.
 */
function sourceOf(event: EventOf<'effectActivate'>, ctx: Context): PokemonRef | undefined {
  const { who, source } = event
  if (source !== undefined || who === undefined || !isAttract(event)) return source
  return loveOf(who, ctx) ?? ctx.active.across(who)
}

/** Whether a Pursuit's activation in this turn called `who` back before its switch. */
export function pursuedBefore(who: PokemonRef, ctx: Context): boolean {
  for (const event of ctx.script.events.slice(0, ctx.at).toReversed()) {
    if (event.kind === 'turn') return false
    if (event.kind === 'effectActivate' && toID(event.effect.name) === PURSUIT) {
      return sameMon(event.who, who)
    }
  }
  return false
}

/**
 * Destiny Bond waits when the faint of its attacker, the Pokémon whose move the log shows last,
 * follows in the turn.
 */
function takesDown(event: EventOf<'effectActivate'>, ctx: Context): boolean {
  if (toID(event.effect.name) !== DESTINY_BOND) return false
  for (const later of ctx.script.events.slice(ctx.at + 1)) {
    if (later.kind === 'turn') return false
    if (later.kind === 'faint' && sameMon(ctx.mover, later.who)) return true
  }
  return false
}

/** Before the faint of Destiny Bond's attacker `who`: the held line, then its bar drains. */
export function takeDown(who: PokemonRef, line: number, ctx: Context): void {
  const held = ctx.takenDown
  if (held === undefined || !sameMon(ctx.mover, who)) return
  ctx.takenDown = undefined
  ctx.print(held.line, effectActivated(ctx.mon(held.who), held.effect))
  drain(who, line, ctx)
}

export function singleTurn(event: EventOf<'singleTurn'>, ctx: Context): void {
  const { who, effect, source, line } = event
  const anim = SINGLE_TURN_ANIM[toID(effect.name)]
  if (anim !== undefined) ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim })
  ctx.print(line, lastsTheTurn(ctx.mon(who), effect, source && ctx.mon(source)))
}

/** Rage starts without a line; the game says it as a hit raises Attack. */
export function singleMove({ who, effect, line }: EventOf<'singleMove'>, ctx: Context): void {
  const phrase = untilNextMove(ctx.mon(who), effect)
  if (phrase !== undefined) ctx.print(line, phrase)
}

/** Psych Up's line, after its animation; the stream holds no stat stages to copy. */
export function copyBoost({ who, from, line }: EventOf<'copyBoost'>, ctx: Context): void {
  ctx.print(line, copiedStats(ctx.mon(who), ctx.mon(from)))
}

/** A block by an ability that leads into its holder's lasting form change says nothing (#171). */
export function block({ who, effect, line }: EventOf<'block'>, ctx: Context): void {
  if (leadsIntoForm(ctx)) return
  ctx.print(line, blocked(ctx.mon(who), effect))
}

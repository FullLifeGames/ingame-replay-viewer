// Held items (plan §6). The stream holds what each Pokémon holds (ITEM). An item a Pokémon gets is
// set first; Thief's theft then plays (`BattleScript_ItemSteal`, no pop-up) and is said. An item
// gone is said, then cleared. An eaten berry shows its pop-up and plays its animation instead
// (`BattleScript_ItemPopUp_Scripting`, then `B_ANIM_HELD_ITEM_BERRY` in
// `BattleScript_BerryCureStatusRet`, `BattleScript_ItemHealHP_RemoveBerry` and
// `BattleScript_ConsumableBerryStatRaise`); the cure or heal after it names the berry. An item
// used for the stat change the next line makes, such as Berserk Gene, shows its pop-up and plays
// the held item animation (`BattleScript_BerserkGene`); the change names the item. White Herb does
// the same before the reset of the lowered stages (`BattleScript_WhiteHerbRet`), and Berry Juice
// before its heal (`BattleScript_ItemHealHP_RemoveItem`). A berry eaten for confusion alone plays
// its animation with no pop-up (`BattleScript_BerryCureConfusionRet`); one that cures a status
// too names itself again as the confusion ends (`BattleScript_BerryCureStatusAndConfusionRet`).
// An item the expansion lacks is text alone (plan §4) and shows no pop-up. A berry that acts as it
// is eaten (`[consumed]`, Custap Berry) says its line after the pop-up and the animation of its
// `[eat]` (`BattleScript_CustapBerryActivation`). Quick Claw's activation shows its pop-up, plays
// the held item animation, then says the same line (`BattleScript_QuickClawActivation`, #134).
// Focus Sash and a berry that weakens a hit (`[weaken]`) end before the hit's `-damage` in the log;
// the game says them in the hit's lines (#105, D8), so their lines wait for it. Focus Sash shows
// its pop-up and plays the hang-on animation before its line, then clears the item
// (`BattleScript_HangedOnMsg`, #134). Focus Band activates before the hit, says the same as the
// hit's result and stays held (#164). Eject Button and Eject Pack show their pop-up, play the held
// item animation and say their line (`BattleScript_EjectItemActivates`); the switch after them
// says no come-back line (#131, D12). Red Card does the same and names the attacker
// (`BattleScript_RedCardActivates`). Fling's item is named before the animation
// (`BattleScript_FlingMessage`), and the log ends it after the hit (#160).
import { Dex, toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PokemonRef } from '../../script/types'
import { itemOf } from '../tables/lookup'
import {
  actedFaster,
  berryWeakened,
  ejected,
  ejects,
  hangsOn,
  heldUpRedCard,
  hungOn,
  isFlung,
  isRedCard,
  isSteal,
  itemRemoved,
  itemShown,
} from '../text/phrases-items'
import { type Context, type EventOf, type HitStage, sameMon } from './context'
import { sayAtHit } from './hits'
import { holdsItemThroughScene, startedByItem } from './paradox'

/** The expansion's number of the item, or undefined for an item it lacks. */
function numberOf(name: string): number | undefined {
  const found = itemOf(name)
  return found.fallback === undefined ? found.number : undefined
}

/** The item's number, or undefined for an item the expansion lacks, which is listed. */
function heldItem(ctx: Context, line: number, name: string): number | undefined {
  ctx.note(line, itemOf(name).fallback)
  return numberOf(name)
}

/**
 * The item the pop-up of `name` shows, or undefined for none. The one home of that decision:
 * every item the expansion has shows its pop-up, one it lacks shows none.
 */
function popUpOf(name: string): number | undefined {
  return numberOf(name)
}

/** Where a pop-up opens: its holder, the item, the log line, and whether the text box empties. */
interface PopUpOf {
  readonly who: PokemonRef
  readonly name: string
  readonly line: number
  readonly flush?: boolean
}

/**
 * Shows the pop-up of `name` over `who` (ITEM_POP_UP: the text box emptied, the pop-up, its
 * wait) and says whether it did. An item the expansion lacks is listed. A Gem and a berry that
 * weakens a hit keep the box (`BattleScript_ItemPopUp_AttackerNoFlush`, #228).
 */
export function itemPopUp(shown: PopUpOf, ctx: Context): boolean {
  heldItem(ctx, shown.line, shown.name)
  return showPopUp(shown, ctx)
}

function showPopUp({ who, name, line, flush = true }: PopUpOf, ctx: Context): boolean {
  const item = popUpOf(name)
  if (item !== undefined) {
    ctx.emit(line, { op: 'itemPopUp', side: ctx.positionOf(who), item, flush })
  }
  return item !== undefined
}

/** The berry `who` ate `offset` events from the one in hand, if it ate one there. */
function eatenAt(offset: number, who: PokemonRef, ctx: Context): string | undefined {
  const event = ctx.near(offset)
  return event?.kind === 'itemEnd' && event.eaten && sameMon(event.who, who)
    ? event.item
    : undefined
}

/** The berry `who` ate on the line before the event in hand, if it ate one there. */
export const eatenBefore = (who: PokemonRef, ctx: Context) => eatenAt(-1, who, ctx)

/**
 * The berry `who` ate for the confusion the event in hand ends: on the line before, or on the
 * line before its status cure (Lum Berry, `BattleScript_BerryCureStatusAndConfusionRet`).
 */
export function eatenForConfusion(who: PokemonRef, ctx: Context): string | undefined {
  const before = ctx.near(-1)
  const cured = before?.kind === 'cureStatus' && sameMon(before.who, who)
  return eatenAt(cured ? -2 : -1, who, ctx)
}

/**
 * Whether the item `name` that `who` ate or used up on the line before showed its pop-up: a berry
 * eaten for its heal (Sitrus Berry), or an item used up for it (Berry Juice).
 */
export function shownBefore(who: PokemonRef, name: string, ctx: Context): boolean {
  const before = eatenBefore(who, ctx) ?? usedUpBefore(who, ctx)
  return before !== undefined && toID(before) === toID(name) && popUpOf(name) !== undefined
}

/**
 * Says the line of a berry that acts as it is eaten, right after `who` ate it, and says whether it
 * did. The `[eat]` before it showed the pop-up and played the animation.
 */
function berryConsumed(event: EventOf<'effectActivate'>, ctx: Context): boolean {
  const { who, effect, line } = event
  if (!event.consumed || who === undefined || effect.kind !== 'item') return false
  const eaten = eatenBefore(who, ctx)
  if (eaten === undefined || toID(eaten) !== toID(effect.name)) return false
  ctx.print(line, actedFaster(ctx.mon(who), eaten))
  return true
}

/** The held items whose activation lets their holder act first in its priority, by id. */
const ACTS_FASTER = new Set(['quickclaw'])

/**
 * Plays a held item that lets `who` act faster as it activates, and says whether it did: its
 * pop-up, the held item animation, its line (`BattleScript_QuickClawActivation`).
 */
function heldActedFaster({ who, effect, line }: EventOf<'effectActivate'>, ctx: Context): boolean {
  if (who === undefined || effect.kind !== 'item' || !ACTS_FASTER.has(toID(effect.name))) {
    return false
  }
  showPopUp({ who, name: effect.name, line }, ctx)
  ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim: 'heldItemEffect' })
  ctx.print(line, actedFaster(ctx.mon(who), effect.name))
  return true
}

/**
 * Plays Focus Band as it holds `who` on, and says whether it did: as the result of the hit after
 * it, its pop-up, the hang-on and its line (`BattleScript_HangedOnMsg`). It stays held.
 */
function heldOn({ who, effect, line }: EventOf<'effectActivate'>, ctx: Context): boolean {
  if (who === undefined || effect.kind !== 'item' || !hangsOn(effect.name)) return false
  const say = () => {
    playHangOn({ who, item: effect.name, line }, ctx)
    ctx.print(line, hungOn(ctx.mon(who), effect.name))
  }
  sayAtHit(who, 'result', say, ctx)
  return true
}

/**
 * Says the line of an item that acts (a berry as it is eaten, Quick Claw, Focus Band) and says
 * whether it did; any other activation is the effect's own line.
 */
export const itemActed = (event: EventOf<'effectActivate'>, ctx: Context) =>
  berryConsumed(event, ctx) || heldActedFaster(event, ctx) || heldOn(event, ctx)

/** Whether `event` ends the confusion of `who`. */
export const endsConfusion = (event: ScriptEvent | undefined, who: PokemonRef) =>
  event?.kind === 'effectEnd' && sameMon(event.who, who) && toID(event.effect.name) === 'confusion'

export function item(event: EventOf<'item'>, ctx: Context): void {
  const { who, cause, source, line } = event
  const number = heldItem(ctx, line, event.item)
  if (number !== undefined) {
    ctx.emit(line, { op: 'item', side: ctx.slotPositionOf(who), slot: who.index, item: number })
  }
  if (isSteal(cause) && source !== undefined) {
    ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim: 'itemSteal' })
  }
  ctx.print(line, itemShown(ctx.mon(who), event.item, cause, source && ctx.mon(source)))
}

/** An item used up by its holder: neither eaten, nor taken, nor gone without a word. */
const usedUp = ({ eaten, silent, cause }: EventOf<'itemEnd'>) =>
  !eaten && !silent && cause === undefined

/** The item `who` used up on the line before the event in hand, if it used one there. */
export function usedUpBefore(who: PokemonRef, ctx: Context): string | undefined {
  const before = ctx.near(-1)
  return before?.kind === 'itemEnd' && usedUp(before) && sameMon(before.who, who)
    ? before.item
    : undefined
}

/** Whether `next` is the heal of `who` by the item `name`. */
const healsBy = (next: ScriptEvent | undefined, who: PokemonRef, name: string) =>
  next?.kind === 'heal' &&
  sameMon(next.who, who) &&
  next.cause?.kind === 'item' &&
  toID(next.cause.name) === toID(name)

/**
 * An item used up for what the next line does: the stat changes @pkmn gives it (`boosts`), the
 * reset of the lowered stages that names it (White Herb), the heal that names it (Berry Juice,
 * `BattleScript_ItemHealHP_RemoveItem`), or the activation of an ability it starts (Booster Energy,
 * `BattleScript_BoosterEnergy`, #197).
 */
function usedForNext(event: EventOf<'itemEnd'>, ctx: Context): boolean {
  if (!usedUp(event)) return false
  const next = ctx.near(1)
  const resets = next?.kind === 'negativeStatReset' && sameMon(next.who, event.who)
  return (
    resets ||
    startedByItem(next, event.who) ||
    healsBy(next, event.who, event.item) ||
    Boolean(Dex.items.get(event.item).boosts)
  )
}

/**
 * The Pokémon whose move took the item: `[of]`, or else the last mover but for `who` itself, since
 * Gen 4 logs Knock Off's end with no `[of]` (`-enditem|<target>|<item>|[from] move: Knock Off`).
 */
function takerOf({ who, cause, source }: EventOf<'itemEnd'>, ctx: Context): PokemonRef | undefined {
  if (source !== undefined || cause?.kind !== 'move') return source
  return sameMon(ctx.mover, who) ? undefined : ctx.mover
}

/**
 * Where the game says the end of an item in the hit after it: Focus Sash as the hit's result, a
 * berry that weakened the hit as the move ends; undefined for any other end.
 */
function hitStageOf(event: EventOf<'itemEnd'>): HitStage | undefined {
  if (event.weakened) return 'moveEnd'
  return usedUp(event) && hangsOn(event.item) ? 'result' : undefined
}

/**
 * An item gone. One whose line the game says in the hit after it waits for that hit, which
 * `hits.ts` plays; the end with no hit after it says its line where the log has it.
 */
export function itemEnd(event: EventOf<'itemEnd'>, ctx: Context): void {
  const say = () => {
    if (event.weakened) weakened(event, ctx)
    else endItem(event, ctx)
  }
  const stage = hitStageOf(event)
  if (stage === undefined) say()
  else sayAtHit(event.who, stage, say, ctx)
}

/** The berry eaten on the line before lessened the hit; that `[eat]` cleared the item. */
function weakened({ who, item, line }: EventOf<'itemEnd'>, ctx: Context): void {
  heldItem(ctx, line, item)
  ctx.print(line, berryWeakened(ctx.mon(who), item))
}

/** Whether `event` is an item used up that switches its holder out (Eject Button, Eject Pack). */
const ejectsBy = (event: EventOf<'itemEnd'>) => usedUp(event) && ejects(event.item)

/**
 * Whether `who` was switched out by its item in this turn, before the switch in hand: the game
 * returns it to its ball with no line (`BattleScript_EjectItemActivates`).
 */
export function ejectedBefore(who: PokemonRef, ctx: Context): boolean {
  for (const event of ctx.script.events.slice(0, ctx.at).toReversed()) {
    if (event.kind === 'turn' || (event.kind === 'switchIn' && sameMon(event.replaces, who))) {
      return false
    }
    if (event.kind === 'itemEnd' && ejectsBy(event) && sameMon(event.who, who)) return true
  }
  return false
}

/** The attacker that the Red Card of `event` sends away, if it is one held up. */
const sentAwayBy = (event: EventOf<'itemEnd'>) =>
  usedUp(event) && isRedCard(event.item) ? event.source : undefined

/**
 * Names the item that `user` throws with Fling, before the animation; the log ends it among the
 * `events` of the move.
 */
export function sayFlung(user: PokemonRef, events: readonly ScriptEvent[], ctx: Context): void {
  for (const event of events) {
    if (event.kind !== 'itemEnd' || !isFlung(event.cause) || !sameMon(event.who, user)) continue
    ctx.playedAhead.add(event)
    sayGone(event, ctx)
  }
}

/** The line of an item gone that shows no pop-up. */
function sayGone(event: EventOf<'itemEnd'>, ctx: Context): void {
  const { who, cause, line } = event
  const source = takerOf(event, ctx)
  ctx.print(line, itemRemoved(ctx.mon(who), event.item, cause, source && ctx.mon(source)))
}

function endItem(event: EventOf<'itemEnd'>, ctx: Context): void {
  const { who, line } = event
  const number = heldItem(ctx, line, event.item)
  if (playsUse(event, ctx)) {
    playUse(event, ctx)
  } else if (!event.silent && !ctx.playedAhead.has(event)) {
    if (usedUp(event) && hangsOn(event.item)) playHangOn(event, ctx)
    sayGone(event, ctx)
  }
  if (number !== undefined && !keptTillSaid(event, ctx))
    ctx.emit(line, { op: 'item', side: ctx.slotPositionOf(who), slot: who.index, item: 0 })
}

/** Where an item hangs its holder on: the holder, the item, the log line. */
interface HangOn {
  readonly who: PokemonRef
  readonly item: string
  readonly line: number
}

/**
 * Focus Sash used up or Focus Band held: its pop-up and the hang-on animation, which
 * `BattleScript_HangedOnMsg` plays before its line.
 */
function playHangOn({ who, item, line }: HangOn, ctx: Context): void {
  showPopUp({ who, name: item, line }, ctx)
  ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim: 'hangedOn' })
}

/** Whether the berry that `who` ate weakens the hit: its `[weaken]` end is next. */
const weakensNext = ({ who }: EventOf<'itemEnd'>, ctx: Context) => {
  const next = ctx.near(1)
  return next?.kind === 'itemEnd' && next.weakened === true && sameMon(next.who, who)
}

/** Whether the item's end is said after the scene it starts, which clears the item (`paradox.ts`). */
const keptTillSaid = ({ who }: EventOf<'itemEnd'>, ctx: Context) => holdsItemThroughScene(who, ctx)

/** Whether an item gone shows its pop-up and its animation in place of a line that it is gone. */
const playsUse = (event: EventOf<'itemEnd'>, ctx: Context) =>
  event.eaten === true ||
  usedForNext(event, ctx) ||
  ejectsBy(event) ||
  sentAwayBy(event) !== undefined

/**
 * An item eaten or used: its pop-up and its animation, and the line of an item that switches its
 * holder or the attacker out. A berry eaten for confusion alone shows no pop-up
 * (`BattleScript_BerryCureConfusionRet`).
 */
function playUse(event: EventOf<'itemEnd'>, ctx: Context): void {
  const { who, line } = event
  if (!(event.eaten && endsConfusion(ctx.near(1), who))) {
    const flush = !weakensNext(event, ctx)
    showPopUp({ who, name: event.item, line, flush }, ctx)
  }
  const anim = event.eaten ? 'heldItemBerry' : 'heldItemEffect'
  ctx.emit(line, { op: 'anim', side: ctx.positionOf(who), anim })
  if (ejectsBy(event)) ctx.print(line, ejected(ctx.mon(who), event.item))
  const attacker = sentAwayBy(event)
  if (attacker !== undefined) ctx.print(line, heldUpRedCard(ctx.mon(who), ctx.mon(attacker)))
}

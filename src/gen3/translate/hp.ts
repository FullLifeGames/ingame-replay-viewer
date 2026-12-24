// HP changes (plan §6), in the order of the expansion's scripts. A move's hit plays its sound and
// hit animation, moves the bar, then says a critical hit and the effectiveness. Damage with a
// cause follows the cause's script (`battle_scripts_1.s`): weather and confusion say it, hit and
// move the bar; poison and burn say it, play the status animation and move the bar; Leech Seed
// drains first; a partial trap plays its turn's animation with the trapping move, says it and moves
// the bar (`BattleScript_WrapTurnDmg`); the crash of a missed kick says it and moves the bar
// (`BattleScript_RecoilIfMiss`, #171); hazards, recoil, items and abilities move the bar before
// the line. A held item's heal shows its pop-up and says nothing (`BattleScript_ItemHealHP_Ret`).
// A heal whose HP shows no status while the Pokémon had one clears the icon after the bar, as
// Healing Wish and Lunar Dance do (`clearstatus` in `BattleScript_EffectHealingWishRestore`).
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import { scaleHp } from '../../script/hp-scale'
import { isRevivalBlessing } from '../../script/refs'
import type { Effect, PokemonRef } from '../../script/types'
import type { Anim } from '../stream/instructions'
import { Gen3Error, logLineOf } from '../errors'
import { moveOf } from '../tables/lookup'
import {
  healed,
  hpSet,
  hurt,
  isGrassyHeal,
  isTrapping,
  revived,
  wishCameTrue,
} from '../text/phrases-hp'
import { type Context, type EventOf, type PrintText, sameMon } from './context'
import { waitsForSwitch } from './dynamax'
import { hit, hitLines } from './hits'
import { itemPopUp, shownBefore } from './items'
import { bar } from './max-hp'
import { clearStatus, STATUS_ANIM, statusAtFaint, statusOf } from './status'
import { zHpTrap } from '../text/phrases-z'

/** `cure` clears the status icon. */
type Step = 'say' | 'hit' | 'bar' | 'cure' | Anim

const SAY_HIT_BAR: readonly Step[] = ['say', 'hit', 'bar']
const SAY_BAR: readonly Step[] = ['say', 'bar']
const BAR_SAY: readonly Step[] = ['bar', 'say']
/** `BattleScript_GrassyTerrainHeals`: the animation, the line, then the bar (#197). */
const GRASSY_HEAL: readonly Step[] = ['simpleHeal', 'say', 'bar']

/**
 * By the cause's id; a trapping move plays its turn's animation (`trapTurn`), then says it; every
 * other cause moves the bar first.
 */
const CAUSED: Readonly<Record<string, readonly Step[]>> = {
  sandstorm: SAY_HIT_BAR,
  hail: SAY_HIT_BAR,
  confusion: SAY_HIT_BAR,
  psn: ['say', STATUS_ANIM.psn, 'bar'],
  tox: ['say', STATUS_ANIM.tox, 'bar'],
  brn: ['say', STATUS_ANIM.brn, 'bar'],
  leechseed: ['leechSeedDrain', 'bar', 'say'],
  curse: SAY_BAR,
  nightmare: SAY_BAR,
  highjumpkick: SAY_BAR,
  jumpkick: SAY_BAR,
  axekick: SAY_BAR,
  supercellslam: SAY_BAR,
  // `BattleScript_DamageNonTypesContinues` (#171); G-Max Steelsurge hurts as a hazard does.
  gmaxvinelash: SAY_HIT_BAR,
  gmaxcannonade: SAY_HIT_BAR,
  gmaxwildfire: SAY_HIT_BAR,
  gmaxvolcalith: SAY_HIT_BAR,
}

type DamageEvent = EventOf<'damage'>
type HealEvent = EventOf<'heal'>
type SetHpEvent = EventOf<'setHp'>
type HpEvent = DamageEvent | HealEvent | SetHpEvent

/**
 * The HP a Substitute costs: the damage with no cause right after its start's line, on the same
 * Pokémon. The engine moves the bar before that line (`BattleScript_EffectSubstitute`), so the
 * start plays the bar and the damage adds nothing.
 */
export function isSubstituteCost(start: ScriptEvent | undefined, cost: DamageEvent): boolean {
  return (
    start?.kind === 'effectStart' &&
    start.silent !== true &&
    toID(start.effect.name) === 'substitute' &&
    cost.cause === undefined &&
    sameMon(start.who, cost.who)
  )
}

/** The kind Showdown puts before a form's name as a cause, which @pkmn/protocol keeps in it. */
const FROM_FORM = 'pokemon: '

/**
 * HP a move's user pays itself (Substitute, Belly Drum) moves the bar with no hit. So does HP a
 * form takes, which Showdown logs from the form (`[from] pokemon: Mimikyu-Busted`): Disguise's loss
 * from Gen 8 on, which `BattleScript_ApplyDisguiseFormChangeHPLoss` plays with no line (#171).
 */
const barAlone = ({ who, cause }: DamageEvent, ctx: Context) =>
  cause === undefined ? sameMon(ctx.mover, who) : cause.name.startsWith(FROM_FORM)

export function damage(event: DamageEvent, ctx: Context): void {
  const { who, cause } = event
  if (isSubstituteCost(ctx.near(-1), event)) return
  if (event.silent || barAlone(event, ctx)) {
    bar(event, ctx)
  } else if (cause === undefined) {
    moveHit(event, ctx)
  } else {
    const trap = isTrapping(cause.name)
    if (trap) trapTurn(event, cause.name, ctx)
    const steps = CAUSED[toID(cause.name)] ?? (trap ? SAY_BAR : BAR_SAY)
    play(steps, event, ctx, hurt(ctx.mon(who), cause, event.source && ctx.mon(event.source)))
  }
}

function moveHit(event: DamageEvent, ctx: Context): void {
  hit(event, event.who, ctx)
  if (!ctx.playedAhead.has(event)) bar(event, ctx)
  hitLines(event, ctx)
}

/**
 * A held item heals as `itemHeal` says; Wish plays and names its wisher; Grassy Terrain's heal
 * plays its animation first. A heal of a Pokémon off the field writes its party slot (`benchHeal`).
 */
export function heal(event: HealEvent, ctx: Context): void {
  const { who, cause, wisher } = event
  if (event.silent) {
    if (!waitsForSwitch(event, ctx)) bar(event, ctx)
    return
  }
  const text = healed(ctx.mon(who), cause, event.source && ctx.mon(event.source))
  if (ctx.active.find(who) === undefined) {
    benchHeal(event, ctx)
  } else if (wisher !== undefined) {
    play(['wishHeal', 'say', 'bar'], event, ctx, wishCameTrue(ctx.mon(wisher)))
    ctx.print(event.line, text)
  } else if (event.zEffect) {
    // The heal Z-Memento leaves (`BattleScript_HealReplacementZMove`); `zEffectAhead` takes the rest.
    play(['wishHeal', 'say', 'bar'], event, ctx, zHpTrap(ctx.mon(who)))
  } else {
    const steps = healSteps(event, ctx)
    play(curesStatus(event, ctx) ? cureAfterBar(steps) : steps, event, ctx, text)
  }
}

/** The steps of a plain heal, by its cause. */
function healSteps(event: HealEvent, ctx: Context): readonly Step[] {
  const { cause } = event
  if (cause?.kind === 'item') return itemHeal(event, cause.name, ctx)
  return isGrassyHeal(cause) ? GRASSY_HEAL : BAR_SAY
}

/**
 * Whether the last line of `who` before the event in hand is its faint: no switch-in or heal of it
 * came after. Revival Blessing, and any heal of a fainted Pokémon, lands there.
 */
function faintedBefore(who: PokemonRef, ctx: Context): boolean {
  const last = ctx.script.events
    .slice(0, ctx.at)
    .findLast(
      (event) =>
        (event.kind === 'faint' || event.kind === 'switchIn' || event.kind === 'heal') &&
        sameMon(event.who, who),
    )
  return last?.kind === 'faint'
}

/** Revival Blessing's heal, whose Pokémon can have fainted under a disguise's name. */
const isRevival = (cause: Effect | undefined) => isRevivalBlessing(cause?.name)

/**
 * A heal of a Pokémon that stands nowhere is Revival Blessing's, on a Pokémon that fainted (#163).
 * It writes the HP and the cleared status to the game's party slot, then prints its line (#231).
 * Any other heal of one off the field is a state the backend does not know and fails by its log
 * line (#197).
 */
function benchHeal(event: HealEvent, ctx: Context): void {
  const { who, line } = event
  if (!isRevival(event.cause) && !faintedBefore(who, ctx)) {
    const at = logLineOf(line, who, ctx.revealed(who))
    throw new Gen3Error(`the heal on ${at} names a Pokémon that is off the field and did not faint`)
  }
  const side = ctx.slotPositionOf(who)
  const max = ctx.hpScale(who)
  const hp = scaleHp(event.hp, max)
  ctx.emit(line, { op: 'maxHp', side, slot: who.index, maxHp: max, hp })
  if (statusAtFaint(ctx, who) !== 'none') clearStatus(who, line, ctx)
  ctx.print(line, revived(ctx.revealed(who).species))
}

/** Whether the heal's HP shows no status while its Pokémon had one; no move is named. */
const curesStatus = ({ who, status }: HealEvent, ctx: Context) =>
  status === undefined && statusOf(ctx, who) !== 'none'

/** `steps` with the status icon cleared right after the bar. */
const cureAfterBar = (steps: readonly Step[]): readonly Step[] =>
  steps.flatMap((step): Step[] => (step === 'bar' ? ['bar', 'cure'] : [step]))

/**
 * A held item's heal says nothing in the expansion: Leftovers and Shell Bell show the pop-up and
 * play the held item effect (`BattleScript_ItemHealHP_Ret`), a berry already shown and played by
 * its `-enditem` heals alone (`BattleScript_ItemHealHP_RemoveBerry`). An item without a pop-up
 * keeps our line as its stand-in.
 */
function itemHeal(event: HealEvent, item: string, ctx: Context): readonly Step[] {
  if (shownBefore(event.who, item, ctx)) return ['simpleHeal', 'bar']
  if (itemPopUp({ who: event.who, name: item, line: event.line }, ctx))
    return ['heldItemEffect', 'simpleHeal', 'bar']
  return ['heldItemEffect', 'bar', 'say']
}

/**
 * The pair of lines one Pain Split logs: the first `[silent]`, the second naming the other
 * Pokémon with the same cause.
 */
const pairs = (
  first: ScriptEvent | undefined,
  second: ScriptEvent | undefined,
): second is SetHpEvent =>
  first?.kind === 'setHp' &&
  second?.kind === 'setHp' &&
  first.silent === true &&
  second.silent !== true &&
  !sameMon(first.who, second.who) &&
  first.cause?.name === second.cause?.name

/**
 * HP set outright. Pain Split moves the user's bar, then the target's, then says it
 * (`BattleScript_EffectPainSplit`); the log sets the target's HP first, so the first line of the
 * pair moves both bars, user first, and the second says the line.
 */
export function setHp(event: SetHpEvent, ctx: Context): void {
  const next = ctx.near(1)
  if (pairs(event, next)) {
    const both = [event, next].toSorted(
      (a, b) => Number(sameMon(ctx.mover, b.who)) - Number(sameMon(ctx.mover, a.who)),
    )
    for (const one of both) bar({ ...one, line: event.line }, ctx)
  } else if (!pairs(ctx.near(-1), event)) {
    bar(event, ctx)
  }
  const text = event.silent === true ? undefined : hpSet(event.cause)
  if (text !== undefined) ctx.print(event.line, text)
}

/** The steps of one HP change; `say` prints `text`. */
function play(steps: readonly Step[], event: HpEvent, ctx: Context, text: PrintText): void {
  const side = ctx.positionOf(event.who)
  for (const step of steps) {
    if (step === 'say') ctx.print(event.line, text)
    else if (step === 'bar') bar(event, ctx)
    else if (step === 'cure') clearStatus(event.who, event.line, ctx)
    else if (step === 'hit') ctx.emit(event.line, { op: 'hit', side, effectiveness: 'normal' })
    else ctx.emit(event.line, { op: 'anim', side, anim: step })
  }
}

/**
 * A partial trap's turn (TRAP_TURN): the game picks the animation by the trapping move
 * (`AnimTask_GetTrappedMoveAnimId`). A move the expansion lacks passes its stand-in, which is
 * listed.
 */
function trapTurn({ who, line }: DamageEvent, move: string, ctx: Context): void {
  const found = moveOf(move)
  ctx.note(line, found.fallback)
  ctx.emit(line, { op: 'trapTurn', side: ctx.positionOf(who), move: found.number })
}

/**
 * Empties the bar of a Pokémon that faints with no HP line in the log: Destiny Bond's attacker
 * and a perish count at 0. The expansion drains the bar before these faints
 * (`BattleScript_DestinyBondTakesLife`, `BattleScript_PerishSongTakesLife`).
 */
export function drain(who: PokemonRef, line: number, ctx: Context): void {
  ctx.emit(line, { op: 'hp', side: ctx.positionOf(who), hp: 0 })
}

// Moves and what they lead to (plan §6): "X used Y!" and the move's animation, which a miss, a
// still move, one without a target and one that did nothing lack, then the lines of a move's
// result.
//
// A move that did nothing plays no animation (#23). The pinned expansion's `Cmd_attackanimation`
// (src/battle_script_commands.c) plays it only
//   if (!(moveResultFlags & MOVE_RESULT_NO_EFFECT) || moveTarget == TARGET_ALL_BATTLERS)
// with (include/constants/battle.h)
//   #define MOVE_RESULT_NO_EFFECT (MOVE_RESULT_MISSED | MOVE_RESULT_FAILED |
//                                  MOVE_RESULT_PROTECTED | MOVE_RESULT_DOESNT_AFFECT_FOE)
// and its failure scripts (BattleScript_AlreadyParalyzed, BattleScript_ButItFailed, Substitute's)
// jump past `attackanimation`. A stat move plays it only `if (WillAnyStatChange())`
// (`StatChangeBeforeChange`, src/battle_move_resolution.c), which holds for a Swagger or Flatter
// that still confuses (`EFFECT_SWAGGER` sets `additionalEffectTriggers`, src/battle_stat_change.c).
// In the battle log that is a `-fail`, an `-immune` or a block (Protect) right after the move, or
// a move whose own lines change nothing on its target but stats at their limit. The game still
// animates a TARGET_ALL_BATTLERS move that did nothing (of Gen 3's moves, Perish Song); this
// module does not tell it apart.
//
// Volt Absorb and Water Absorb take the move in before its animation (#36): `CanAbilityAbsorbMove`
// (src/battle_util.c) runs in `TARGET_FAILURE_TARGET_BLOCKED` (src/battle_move_resolution.c),
// which sets MOVE_RESULT_FAILED. Showdown logs it as a heal of the target by its ability right
// after the move, or an `-immune` at full HP. The rule reads no ability names.
import { Dex } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PlacedRef, PokemonRef } from '../../script/types'
import { animGap } from '../fallbacks'
import type { Instruction } from '../stream/instructions'
import { chargeTurnOf } from '../tables/charge'
import { moveOf, typeOf } from '../tables/lookup'
import { chargeLine } from '../text/phrases-charge'
import {
  critical,
  effective,
  failed,
  immune,
  missed,
  noTarget as noTargetLeft,
  oneHitKo,
  usedMove,
} from '../text/phrases'
import type { BattlerPosition } from '../stream/format'
import { namedPosition } from './active'
import { type Context, type EventOf, sameMon } from './context'
import { animTurnOf, animTurnOfAnim, CHARGE_TURN } from './anim-turn'
import { afterHitTurn, hide, showBeforeMove } from './hidden'
import { startMove } from './hits'
import { sayFlung } from './items'
import { sayAhead } from './effects'
import { playGemsAhead } from './gems'
import { leadsIntoForm } from './lasting-forms'
import { eventsOfMove, moveInHand } from './move-events'
import { primalFail, sayWindsAhead } from './primal-weather'
import { proteanBeforeMove } from './protean'
import { playInOrder } from './spread'
import { asShown } from './synchronize'
import { setTerrainOfMove } from './terrain'

/** The events right after a move that mean it did nothing: MISSED is the move's own `miss` flag. */
const NO_EFFECT: ReadonlySet<ScriptEvent['kind']> = new Set(['fail', 'immune', 'block'])

/** The first event after the move in hand past those played ahead: a status Z-Move's Z effect. */
function afterPlayedAhead(ctx: Context): number {
  let offset = 1
  for (let event = ctx.near(offset); event !== undefined; event = ctx.near(++offset)) {
    if (!ctx.playedAhead.has(event)) break
  }
  return offset
}

/** Whom the move is at: those a spread move hits, its one target, or else its user. */
const targetsOf = ({ user, target = user, spread = [target] }: EventOf<'move' | 'anim'>) => spread

/** Whether the move hit nobody: a spread move names whom it hit, any other has a line after it. */
const hitsNobody = ({ spread }: EventOf<'move' | 'anim'>, next: ScriptEvent | undefined) =>
  spread === undefined ? next !== undefined && NO_EFFECT.has(next.kind) : spread.length === 0

/** Whether `event` is a line of one of the move's targets. */
const onTarget = (event: ScriptEvent, move: EventOf<'move'>) =>
  'who' in event && targetsOf(move).some((target) => sameMon(event.who, target))

/**
 * Whether a line of the move shows that it changed something: a line on its target other than a
 * limit or a no-effect line, or its user's faint (Memento). Another Pokémon's lines do not count.
 */
function changed(event: ScriptEvent, move: EventOf<'move'>): boolean {
  if (event.kind === 'statLimit' || NO_EFFECT.has(event.kind)) return false
  if (event.kind === 'faint') return sameMon(event.who, move.user)
  return onTarget(event, move)
}

/** Whether the move's own lines hold a stat of its target at its limit and change nothing else. */
function onlyLimits(move: EventOf<'move'>, events: readonly ScriptEvent[]): boolean {
  const limit = (event: ScriptEvent) => event.kind === 'statLimit' && onTarget(event, move)
  return events.some(limit) && !events.some((event) => changed(event, move))
}

/** Whether the move's target took it in by its ability: a heal by an ability, right after it. */
function absorbed(next: ScriptEvent | undefined, event: EventOf<'move'>): boolean {
  const { user, target, spread } = event
  if (spread !== undefined) return false
  if (next?.kind !== 'heal' || next.cause?.kind !== 'ability' || target === undefined) return false
  return !sameMon(user, target) && sameMon(next.who, target)
}

/**
 * Whether the move in hand did nothing: it hit nobody, an absorb, or only stats at limit. A block
 * that leads into a lasting form change is a disguise the move hits for 0 HP (#171).
 */
function didNothing(event: EventOf<'move'>, events: readonly ScriptEvent[], ctx: Context): boolean {
  const offset = afterPlayedAhead(ctx)
  const next = ctx.near(offset)
  const nobody = hitsNobody(event, next) && !leadsIntoForm(ctx, offset)
  if (nobody || absorbed(next, event)) return true
  // A spread move's first lines can be of a Pokémon it does not hit.
  return (next?.kind === 'statLimit' || event.spread !== undefined) && onlyLimits(event, events)
}

/** What the MOVE op plays: a move's animation, and the type its look reads, if the log names one. */
interface Look {
  readonly move: string
  readonly type?: number
}

/**
 * The type a look of `name` names by its last word (`Ivy Cudgel Water`, `Tera Blast Fire`), as
 * the game's number; undefined for a look that names no type (`Shell Side Arm Physical`).
 */
function typeOfLook(look: string, name: string): number | undefined {
  const word = look.slice(name.length + 1)
  return look === `${name} ${word}` ? typeOf(word) : undefined
}

/**
 * The move whose animation the MOVE op plays: the move an `[anim]` names, else the move itself.
 * A look by type plays the move's own animation with that type (#89); another look the game lacks
 * (no move in @pkmn's Dex) plays the move's own and notes it.
 */
function animatedMove({ move: name, anim: look, line }: EventOf<'move'>, ctx: Context): Look {
  if (look === undefined) return { move: name }
  if (Dex.moves.get(look).exists) {
    ctx.note(line, moveOf(look).fallback)
    return { move: look }
  }
  const type = typeOfLook(look, name)
  if (type !== undefined) return { move: name, type }
  ctx.note(line, animGap(look, name))
  return { move: name }
}

/** Sleep Talk and a locked move (`calledBy`) change nothing: the game says "used" each time. */
export function move(event: EventOf<'move'>, ctx: Context): void {
  const { user, line } = event
  ctx.note(line, moveOf(event.move).fallback)
  ctx.print(line, usedMove(ctx.mon(user), event.move))
  ctx.mover = user
  proteanBeforeMove(event, afterPlayedAhead(ctx), ctx)
  const events = eventsOfMove(ctx.script, event, ctx.at + afterPlayedAhead(ctx))
  setTerrainOfMove(event, events, ctx)
  const shown = asShown(event, events)
  const unplayed = shown.miss ?? shown.still ?? shown.notarget ?? didNothing(shown, events, ctx)
  playInOrder(
    event,
    () => {
      const played = unplayed ? undefined : animate(shown, events, ctx)
      afterHitTurn(event, played, events, ctx)
      startMove(events, played, ctx)
    },
    ctx,
  )
}

/**
 * Whether a move is at the foes as a whole, so that it plays once at the left one
 * (`GetBattleMoveTarget`, src/battle_util.c): one that does damage or changes stats. Any other, such
 * as Dark Void, plays at the first one it works on (`Cmd_attackanimation`).
 */
function isAtFoes({ move: name, spread }: EventOf<'move' | 'anim'>): boolean {
  if (spread === undefined) return false
  const { target, category, boosts } = Dex.moves.get(name)
  return target.startsWith('allAdjacent') && (category !== 'Status' || Boolean(boosts))
}

/** Whom the animation is at: the left foe, even behind Protect, or the first one the move hits. */
function aimOf(event: EventOf<'move' | 'anim'>, ctx: Context): PlacedRef {
  const [target = event.user] = targetsOf(event)
  return (isAtFoes(event) ? ctx.active.across(event.user) : undefined) ?? target
}

/** The MOVE of a move line, on the turn and with the look its lines name. */
function animate(
  event: EventOf<'move'>,
  events: readonly ScriptEvent[],
  ctx: Context,
): Instruction {
  const animTurn = animTurnOf(event, events, ctx)
  sayFlung(event.user, events, ctx)
  sayAhead(events, ctx)
  if (!ctx.spreads.has(event)) playGemsAhead(event.user, events, ctx)
  sayWindsAhead(events, ctx)
  showBeforeMove(event, animTurn, ctx)
  return playMove({ ...event, ...animatedMove(event, ctx) }, aimOf(event, ctx), animTurn, ctx)
}

interface Played {
  readonly line: number
  readonly user: PlacedRef
  readonly move: string
  /** The type the animation reads, written as MOVE_TYPE right before the MOVE (#89). */
  readonly type?: number
}

/**
 * Where a move at `target` plays: at its position, or, once it left the field, at the Pokémon out
 * on its side. With nobody out there it plays at the empty place the target names, as the game
 * plays Spikes after the foe's Explosion (#146); rule 4 lets MOVE's target name it.
 */
function aimedAt(target: PlacedRef, ctx: Context): BattlerPosition {
  const [left] = ctx.active.on(target.side)
  return ctx.active.find(target) ?? namedPosition(left ?? target)
}

/**
 * The MOVE of `move` by its user at `target` on the animation turn `animTurn`, after the
 * MOVE_TYPE of its look's type, if it has one. No MOVE and no TURN may come between the two:
 * both clear the type.
 */
export function playMove(
  { line, user, move: name, type }: Played,
  target: PlacedRef,
  animTurn: number,
  ctx: Context,
): Instruction {
  const played: Instruction = {
    op: 'move',
    user: ctx.positionOf(user),
    target: aimedAt(target, ctx),
    move: moveOf(name).number,
    animTurn,
  }
  if (type !== undefined) ctx.emit(line, { op: 'moveType', type })
  ctx.emit(line, played)
  return played
}

/**
 * Gen 1 and 2 log a miss with no target (`|-miss|<user>`) right after the move, which names
 * one: the miss takes the move's target, so the game's "avoided" line fits.
 */
function targetOfMiss({ user, target }: EventOf<'miss'>, ctx: Context): PokemonRef | undefined {
  if (target !== undefined) return target
  const before = ctx.near(-1)
  return before?.kind === 'move' && sameMon(before.user, user) ? before.target : undefined
}

export function miss(event: EventOf<'miss'>, ctx: Context): void {
  const target = targetOfMiss(event, ctx)
  ctx.print(event.line, missed(ctx.mon(event.user), target && ctx.mon(target)))
}

export function immunity({ who, effect, line }: EventOf<'immune'>, ctx: Context): void {
  ctx.print(line, immune(ctx.mon(who), effect))
}

export function failure(event: EventOf<'fail'>, ctx: Context): void {
  if (primalFail(event, ctx)) return
  const { who, effect, weak, line } = event
  ctx.print(line, failed(ctx.mon(who), effect, weak))
}

/** After the hit that knocked its target out: the move's result line. */
export function ohko({ line }: EventOf<'ohko'>, ctx: Context): void {
  ctx.print(line, oneHitKo())
}

/** The move said its "used" line and played no animation (`[notarget]`); now it fails. */
export function noTarget({ line }: EventOf<'noTarget'>, ctx: Context): void {
  ctx.print(line, noTargetLeft())
}

/** A critical hit that no hit took in. */
export function crit({ line }: EventOf<'crit'>, ctx: Context): void {
  ctx.print(line, critical())
}

export function effectiveness(event: EventOf<'effectiveness'>, ctx: Context): void {
  ctx.print(event.line, effective(event))
}

/**
 * A two-turn move's charge turn, after its `[still]` move line (`BattleScript_TwoTurnMoveCharging`):
 * the move's charge line and the charge animation, in the order its charge-turn table gives.
 */
export function prepare(event: EventOf<'prepare'>, ctx: Context): void {
  const { user, line } = event
  const charge = chargeTurnOf(event.move)
  const play = () => {
    showBeforeMove(event, CHARGE_TURN, ctx)
    playMove(event, event.target ?? user, CHARGE_TURN, ctx)
  }
  const say = () => {
    const target = event.target && ctx.mon(event.target)
    ctx.print(line, chargeLine(ctx.mon(user), event.move, charge?.stringId, target))
  }
  if (charge?.animationFirst === true) {
    play()
    say()
  } else {
    say()
    play()
  }
  hide(event, ctx)
}

/**
 * Whether `event` is a later hit of a move whose line played the first one, as Dragon Darts logs
 * it; Solar Beam's line in sun is `[still]`, and its `-anim` plays the move's one animation.
 */
function laterHit(event: EventOf<'anim'>, ctx: Context): boolean {
  const own = moveInHand(ctx.script, ctx.at)
  return own?.move === event.move && own.still !== true
}

/**
 * A hit on its charge turn, as Solar Beam's in sun, or a later hit that empties the text box first
 * (`laterHit`); one that misses or fails plays nothing.
 */
export function anim(event: EventOf<'anim'>, ctx: Context): void {
  if (event.miss || event.notarget || hitsNobody(event, ctx.near(1))) return
  const play = () => {
    const animTurn = animTurnOfAnim(event)
    if (laterHit(event, ctx)) ctx.emit(event.line, { op: 'flushTextBox' })
    showBeforeMove(event, animTurn, ctx)
    playMove(event, aimOf(event, ctx), animTurn, ctx)
  }
  playInOrder(event, play, ctx)
}

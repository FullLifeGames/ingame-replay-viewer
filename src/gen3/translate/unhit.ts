// The lines of a move that did nothing on a target (#23, #228): a miss, an immunity, a failure.
// The pinned expansion's scripts pause before each (`line-pause.ts`). A move that its own
// condition keeps from a target says it at once, waits SHORT and empties the box
// (`BattleScript_ItDoesntAffectScrTarget`). An ability's line pauses before its pop-up
// (`pop-up-wait.ts`), or behind it where its script does (`BEHIND_POP_UP`). A weather move that a
// primal weather keeps out says the primal line and then pauses again before "But it failed!", as
// its animation does on a missed result.
import { Dex, toID } from '@pkmn/dex'

import type { PokemonRef } from '../../script/types'
import { failed, immune, missed, noTarget as noTargetLeft } from '../text/phrases'
import { blocked } from '../text/phrases-turn'
import { type Context, type EventOf, sameMon } from './context'
import { BEHIND_POP_UP, type LinePause, RESULT_PAUSES } from './line-pause'
import { LINE_WAITS } from './line-wait'
import { moveInHand } from './move-events'
import { primalFail } from './primal-weather'

/**
 * The moves whose effect sends a target to `BattleScript_ItDoesntAffectScrTarget`, by @pkmn's id;
 * a spec reads the effects from the tree.
 */
export const OWN_CONDITION: ReadonlySet<string> = new Set([
  'dreameater',
  'endeavor',
  'synchronoise',
  'rototiller',
  'flowershield',
])

/** Writes the pause of `row`'s script, before its line. */
function pause(row: LinePause | undefined, line: number, ctx: Context): void {
  if (row !== undefined) ctx.emit(line, { op: 'pause', wait: row.wait, lead: 0 })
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
  pause(RESULT_PAUSES.missed, event.line, ctx)
  ctx.print(event.line, missed(ctx.mon(event.user), target && ctx.mon(target)))
}

/**
 * Whether the move in hand keeps itself from the target: a one-hit KO by level, or an effect's own
 * condition on a target whose type the move would reach. A target of the type that a one-hit KO
 * cannot touch (the dex's `ohko`) is immune by type, which the game checks first
 * (`BattleScript_DoesntAffectScripting`).
 */
function keepsItself({ who, ohko }: EventOf<'immune'>, ctx: Context): boolean {
  const move = moveInHand(ctx.script, ctx.at)
  const species = ctx.script.teams[who.side][who.index]?.species
  const { types } = Dex.species.get(species ?? '')
  if (ohko) {
    const spared = move === undefined ? undefined : Dex.moves.get(move.move).ohko
    return !types.some((type) => type === spared)
  }
  if (move === undefined || !OWN_CONDITION.has(toID(move.move))) return false
  return Dex.getImmunity(Dex.moves.get(move.move).type, types)
}

/** The pause behind the pop-up of an ability whose script has it there, if `cause` is one. */
function behindPopUp({ cause }: EventOf<'immune'>): LinePause | undefined {
  const abilities: readonly string[] = BEHIND_POP_UP.abilities
  return cause?.kind === 'ability' && abilities.includes(toID(cause.name))
    ? BEHIND_POP_UP
    : undefined
}

export function immunity(event: EventOf<'immune'>, ctx: Context): void {
  const { who, effect, cause, line } = event
  const text = immune(ctx.mon(who), effect)
  if (cause?.kind === 'ability' || effect !== undefined) {
    pause(behindPopUp(event), line, ctx)
    ctx.print(line, text)
  } else if (keepsItself(event, ctx)) {
    ctx.print(line, text, LINE_WAITS.itDoesntAffect)
    ctx.emit(line, { op: 'flushTextBox' })
  } else {
    pause(RESULT_PAUSES.notAffected, line, ctx)
    ctx.print(line, text)
  }
}

/** The rows of the failures with a line of their own, by the effect's id. */
const ALREADY: Readonly<Partial<Record<string, LinePause>>> = {
  slp: RESULT_PAUSES.alreadyAsleep,
  par: RESULT_PAUSES.alreadyParalyzed,
  brn: RESULT_PAUSES.alreadyBurned,
  psn: RESULT_PAUSES.alreadyPoisoned,
  tox: RESULT_PAUSES.alreadyPoisoned,
  substitute: RESULT_PAUSES.hasSubstitute,
  shedtail: RESULT_PAUSES.hasSubstitute,
}

/** The pause before a failure's line: none where an ability caused it or keeps a stat. */
function failurePause({ cause, effect, weak }: EventOf<'fail'>): LinePause | undefined {
  if (cause?.kind === 'ability') return undefined
  if (weak) return RESULT_PAUSES.substituteWeak
  const id = toID(effect?.name)
  return id === 'unboost' ? undefined : (ALREADY[id] ?? RESULT_PAUSES.failed)
}

/**
 * A move that a Dynamaxed target keeps off: the log names Dynamax as what failed, or as its cause
 * where it names the move (Grass Knot). The game says the line of a block by Dynamax.
 */
function dynamaxBlock({ who, effect, cause, line }: EventOf<'fail'>, ctx: Context): boolean {
  const dynamax = [effect, cause].find((named) => toID(named?.name) === 'dynamax')
  if (dynamax === undefined) return false
  pause(RESULT_PAUSES.blockedByDynamax, line, ctx)
  ctx.print(line, blocked(ctx.mon(who), dynamax))
  return true
}

export function failure(event: EventOf<'fail'>, ctx: Context): void {
  if (primalFail(event, ctx) || dynamaxBlock(event, ctx)) return
  const { who, effect, weak, line } = event
  pause(failurePause(event), line, ctx)
  ctx.print(line, failed(ctx.mon(who), effect, weak))
}

/** The move said its "used" line and played no animation (`[notarget]`); now it fails. */
export function noTarget({ line }: EventOf<'noTarget'>, ctx: Context): void {
  pause(RESULT_PAUSES.failed, line, ctx)
  ctx.print(line, noTargetLeft())
}

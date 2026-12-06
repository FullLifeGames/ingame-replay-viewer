// A move's hits (plan §6) and multi-hit moves (#15), as the pinned expansion plays them. A hit
// plays its sound and hit animation; the critical hit and effectiveness lines follow the bar.
//
// A multi-hit move says "used" once (`CancelerAttackstring`, src/battle_move_resolution.c), then
// `MoveEndMultihitMove` empties the text box (`BattleScript_FlushMessageBox`) and restarts the
// canceler for every later hit, so the "used" line or the last critical hit line stays up until
// then, and each hit plays the move's animation (`CancelerMoveAnimation`), the hit, the bar and its
// critical hit line. The effectiveness waits for the last hit (`Cmd_resultmessage`,
// src/battle_script_commands.c); `BattleScript_MultiHitPrintStrings` (data/battle_scripts_1.s)
// says it, then the count line.
// `MOVEEND_FAINT_BLOCK` runs before `MOVEEND_MULTIHIT_MOVE`, so a target that the last hit knocks
// out faints before both lines (upstream's test/battle/move_effect/multi_hit.c). Showdown logs
// `-hitcount` once after the last hit and the faint after it (data/mods/gen3/scripts.ts).
import type { ScriptEvent } from '../../script/events'
import type { PlacedRef, PokemonRef } from '../../script/types'
import type { Instruction } from '../stream/instructions'
import type { Mon } from '../text/names'
import { critical, effective, hitCount as countLine, type Said } from '../text/phrases'
import { type Context, type EventOf, type HitStage, type Placed, sameMon } from './context'

type Struck = EventOf<'damage' | 'effectEnd' | 'effectActivate'>

/** After `move` played its MOVE, or none: a move whose lines count its hits is a multi-hit one. */
export function startMove(
  events: readonly ScriptEvent[],
  played: Instruction | undefined,
  ctx: Context,
): void {
  const count = events.find((event) => event.kind === 'hitCount')
  ctx.multiHit = count && {
    move: played,
    faints: events.some(
      (event) => event.kind === 'faint' && event.line > count.line && sameMon(event.who, count.who),
    ),
    hits: 0,
    effectiveness: undefined,
  }
}

/**
 * The hit of `event` on `who`; before every hit after the first, a multi-hit move empties the text
 * box and plays its MOVE again. A spread move played its hits together ahead of their lines.
 */
export function hit(event: Struck, who: PlacedRef, ctx: Context): void {
  if (ctx.playedAhead.has(event)) return
  const { line, effectiveness = 'normal' } = event
  const multiHit = ctx.multiHit
  if (multiHit !== undefined) {
    if (multiHit.hits > 0) nextHit(line, multiHit.move, ctx)
    multiHit.hits += 1
  }
  ctx.emit(line, { op: 'hit', side: ctx.positionOf(who), effectiveness })
}

function nextHit(line: number, move: Instruction | undefined, ctx: Context): void {
  ctx.emit(line, { op: 'flushTextBox' })
  if (move !== undefined) ctx.emit(line, move)
}

/**
 * The lines after a hit: a critical hit, an item's result (Focus Sash), the effectiveness, which a
 * multi-hit move holds, then an item's line as the move ends (a berry that weakened the hit).
 */
export function hitLines(event: Struck, ctx: Context): void {
  if (event.crit) ctx.print(event.line, critical(hitBySpread(event, ctx)))
  sayHeld(event.who, 'result', ctx)
  const said = saidOf(event)
  if (said !== undefined) {
    if (ctx.multiHit === undefined) sayEffective(event, said, ctx)
    else ctx.multiHit.effectiveness = said
  }
  sayHeld(event.who, 'moveEnd', ctx)
}

/** The effectiveness line a hit took in, with Champions' tier, if it took one. */
function saidOf({ effectiveness, tier }: Struck): Said | undefined {
  if (effectiveness === undefined) return undefined
  return tier === undefined ? { effectiveness } : { effectiveness, tier }
}

/** The Pokémon of `event` as the lines of a spread move name it; undefined for any other move. */
const hitBySpread = (event: Struck, ctx: Context): Mon | undefined =>
  ctx.spread?.hits.some((one) => one === event) === true && event.who !== undefined
    ? ctx.mon(event.who)
    : undefined

/** The effectiveness of a hit, unless the line for two foes says it. */
function sayEffective(event: Struck, said: Said, ctx: Context): void {
  const mon = hitBySpread(event, ctx)
  const ally = mon && allyHitAlike(event, ctx)
  // `ShouldPrintTwoFoesMessage` (src/battle_script_commands.c): the foe opposite the user says it.
  if (ally !== undefined && event.who?.position !== ctx.spread?.user.position) return
  ctx.print(event.line, effective(said, mon, ally && ctx.mon(ally)))
}

/**
 * The other foe, if the spread move hit both alike: the same effectiveness and the same tier, since
 * the game holds a tier 2 result as a result of its own.
 */
function allyHitAlike(hit: Struck, { spread }: Context): PlacedRef | undefined {
  const { who } = hit
  if (who === undefined || spread === undefined || who.side === spread.user.side) return undefined
  const alike = spread.hits.find(
    (one) =>
      one.who.side === who.side &&
      one.who.position !== who.position &&
      one.effectiveness === hit.effectiveness &&
      one.tier === hit.tier,
  )
  return alike?.who
}

/** Whether `next` is a move's hit on `who`. */
const hitOn = (next: ScriptEvent | undefined, who: PokemonRef, ctx: Context) =>
  next?.kind === 'damage' &&
  next.cause === undefined &&
  next.silent !== true &&
  sameMon(next.who, who) &&
  !sameMon(ctx.mover, who)

/**
 * Says what `say` writes where the log has it, or, when a move's hit on `who` comes next, holds
 * it for that hit, which `hitLines` says at `stage`: an item's end (#105, D8) and a Z-Move through
 * protection (#131).
 */
export function sayAtHit(who: PokemonRef, stage: HitStage, say: () => void, ctx: Context): void {
  if (!hitOn(ctx.near(1), who, ctx)) {
    say()
    return
  }
  const placed: Placed[] = []
  ctx.capture(placed, say)
  ctx.afterHit = { who, stage, placed }
}

/** The instructions held for the hit on `who` at `stage`, if any were. */
function sayHeld(who: PokemonRef | undefined, stage: HitStage, ctx: Context): void {
  const held = ctx.afterHit
  if (held?.stage !== stage || !sameMon(who, held.who)) return
  ctx.afterHit = undefined
  for (const { line, instruction } of held.placed) ctx.emit(line, instruction)
}

/** The held effectiveness and the count line, or both held for the faint of the target. */
export function hitCount({ who, hits, line }: EventOf<'hitCount'>, ctx: Context): void {
  const multiHit = ctx.multiHit
  ctx.multiHit = undefined
  const held = multiHit?.effectiveness
  const texts = [...(held === undefined ? [] : [effective(held)]), countLine(hits)]
  if (multiHit?.faints === true) ctx.afterFaint = { who, line, texts }
  else for (const text of texts) ctx.print(line, text)
}

/** After the "fainted!" line of `who`: the lines its multi-hit move held for it. */
export function afterFaint(who: PokemonRef, ctx: Context): void {
  const held = ctx.afterFaint
  if (held === undefined || !sameMon(held.who, who)) return
  ctx.afterFaint = undefined
  for (const text of held.texts) ctx.print(held.line, text)
}

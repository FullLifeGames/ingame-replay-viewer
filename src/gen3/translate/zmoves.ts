// Z-Moves (#131), as the pinned expansion plays them. `CancelerZMoves`
// (src/battle_move_resolution.c) runs before `CancelerAttackstring` and calls
// `BattleScript_ZMoveActivateStatus` for a status move, else `BattleScript_ZMoveActivateDamaging`
// (data/battle_scripts_1.s). Both empty the text box, say STRINGID_ZPOWERSURROUNDS and play
// B_ANIM_ZMOVE_ACTIVATE with no `waitmessage` between them, which Z_POWER plays (#132) right after
// the line (PRINT_WAIT none, #146). The damaging one then says
// STRINGID_ZMOVEUNLEASHED, and the attack string names the Z-Move, which `battle_util.c` put in
// place of the base move. The status one runs `setzeffect` first: `SetZEffect`
// (src/battle_z_move.c) says STRINGID_ZMOVEALLSTATSUP for Z_EFFECT_ALL_STATS_UP_1 and raises the
// five stats (`BattleScript_AllStatsUpZMove`); a one-stat effect plays the plain stat change
// (`BattleScript_MoveEffectStatChange`). Its attack string then names the base move. A stat at
// its limit says STRINGID_STATSWONTINCREASE in its place in the queue (`IncreaseStat`,
// src/battle_stat_change.c), and the all-stats effect says nothing when no stat can rise.
// Showdown logs the raises after the move line, so the Z-Power plays them before the move's
// "used" line. A Z-Move through protection says STRINGID_COULDNTFULLYPROTECT as the move ends
// (`MoveEndProtectBypassEffects`, `BattleScript_CouldntFullyProtect`), after the hit's lines.
import { Dex } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PokemonRef } from '../../script/types'
import { Gen3Error, logLineOf } from '../errors'
import {
  notFullyProtected,
  saysAllStatsUp,
  zAllStatsUp,
  zPowerSurrounds,
  zUnleashed,
} from '../text/phrases-z'
import { type Context, type EventOf, sameMon } from './context'
import { sayAtHit } from './hits'
import { LINE_WAITS } from './line-wait'
import { playStatRun } from './stats'

/** The Z-Move that the Z-Power in hand leads to: the next event, a Z-Move of the same Pokémon. */
function zMoveAfter({ who, line }: EventOf<'zPower'>, ctx: Context): EventOf<'move'> {
  const next = ctx.near(1)
  if (next?.kind === 'move' && next.zMove === true && sameMon(next.user, who)) return next
  const at = logLineOf(line, who, ctx.revealed(who))
  throw new Gen3Error(`the Z-Power on ${at} is followed by no Z-Move of its own`)
}

type ZEffectLine = EventOf<'statChange'> | EventOf<'statLimit'>

/**
 * Whether `event` is a stat line of the Z effect of `who`, which `boosted` names the stats of:
 * a raise Showdown marks `[zeffect]`, or one of those stats at its limit, which it logs with no
 * mark. Each stat plays once: a second line of a stat in `run` is the move's own (Work Up).
 */
function ofZEffect(
  event: ScriptEvent | undefined,
  who: PokemonRef,
  boosted: ReadonlySet<string>,
  run: readonly ZEffectLine[],
): event is ZEffectLine {
  if (event?.kind !== 'statChange' && event?.kind !== 'statLimit') return false
  if (!sameMon(event.who, who) || run.some(({ stat }) => stat === event.stat)) return false
  return event.kind === 'statChange' ? event.zEffect === true : boosted.has(event.stat)
}

/** The Z effect's stat lines of `who` that Showdown logs after its status Z-Move. */
function zEffectsAfter(who: PokemonRef, move: string, ctx: Context): ZEffectLine[] {
  const boosted = new Set(Object.keys(Dex.moves.get(move).zMove?.boost ?? {}))
  const run: ZEffectLine[] = []
  let event = ctx.near(2)
  while (ofZEffect(event, who, boosted, run)) {
    run.push(event)
    event = ctx.near(run.length + 2)
  }
  return run
}

/** The Z-Power's lines before the Z-Move; a status Z-Move's Z effect plays here. */
export function zPower(event: EventOf<'zPower'>, ctx: Context): void {
  const { who, line } = event
  const move = zMoveAfter(event, ctx)
  const mon = ctx.mon(who)
  const status = Dex.moves.get(move.move).category === 'Status'
  ctx.emit(line, { op: 'flushTextBox' })
  ctx.print(line, zPowerSurrounds(mon), status ? LINE_WAITS.zPowerStatus : LINE_WAITS.zPower)
  ctx.emit(line, { op: 'zPower', side: ctx.positionOf(who) })
  if (!status) {
    ctx.print(line, zUnleashed(mon))
    return
  }
  const run = zEffectsAfter(who, move.move, ctx)
  const allStats = saysAllStatsUp(move.move)
  if (allStats && !run.some(({ kind }) => kind === 'statChange')) {
    for (const limit of run) ctx.playedAhead.add(limit)
    return
  }
  if (allStats) ctx.print(run[0]?.line ?? line, zAllStatsUp(mon))
  playStatRun(run, ctx)
}

/** A Z-Move through the protection of `who`: its line waits for the hit after it. */
export function zBroken({ who, line }: EventOf<'zBroken'>, ctx: Context): void {
  sayAtHit(
    who,
    'moveEnd',
    () => {
      ctx.print(line, notFullyProtected(ctx.mon(who)))
    },
    ctx,
  )
}

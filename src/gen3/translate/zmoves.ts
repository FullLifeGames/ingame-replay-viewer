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
// The other Z effects (#171) say their lines from `gZEffectStringIds`: Z_EFFECT_RESET_STATS,
// Z_EFFECT_BOOST_CRITS and Z_EFFECT_FOLLOW_ME through `BattleScript_ZEffectPrintString`,
// Z_EFFECT_RECOVER_HP after the bar (`BattleScript_RecoverHPZMove`), and
// Z_EFFECT_RESTORE_REPLACEMENT_HP at the move and again as the next Pokémon comes in. Z_EFFECT_CURSE
// is Z_EFFECT_ATK_UP_1 for a Pokémon that is no Ghost, else Z_EFFECT_RECOVER_HP.
// Showdown logs the Z effect after the move line, so the Z-Power plays it before the move's
// "used" line. A Z-Move through protection says STRINGID_COULDNTFULLYPROTECT as the move ends
// (`MoveEndProtectBypassEffects`, `BattleScript_CouldntFullyProtect`), after the hit's lines.
import { Dex, toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PokemonRef } from '../../script/types'
import { Gen3Error, logLineOf } from '../errors'
import { singleTurn as lastsTheTurn } from '../text/phrases-turn'
import {
  notFullyProtected,
  saysAllStatsUp,
  zAllStatsUp,
  zBoostCrit,
  zHpTrap,
  zPowerSurrounds,
  zResetStats,
  zRestoreHp,
  zUnleashed,
} from '../text/phrases-z'
import { type Context, type EventOf, sameMon } from './context'
import { sayAtHit } from './hits'
import { bar } from './max-hp'
import { LINE_WAITS } from './line-wait'
import { playStatRun, restoreStats } from './stats'

/** The Z-Move that the Z-Power in hand leads to: the next event, a Z-Move of the same Pokémon. */
function zMoveAfter({ who, line }: EventOf<'zPower'>, ctx: Context): EventOf<'move'> {
  const next = ctx.near(1)
  if (next?.kind === 'move' && next.zMove === true && sameMon(next.user, who)) return next
  const at = logLineOf(line, who, ctx.revealed(who))
  throw new Gen3Error(`the Z-Power on ${at} is followed by no Z-Move of its own`)
}

type ZStatLine = EventOf<'statChange'> | EventOf<'statLimit'>
type ZMarked = EventOf<'heal' | 'effectStart' | 'negativeStatReset' | 'singleTurn'>
type ZEffectLine = ZStatLine | ZMarked | EventOf<'effectActivate'>

const MARKED: ReadonlySet<ScriptEvent['kind']> = new Set<ScriptEvent['kind']>([
  'statChange',
  'heal',
  'effectStart',
  'negativeStatReset',
  'singleTurn',
])

const isStatLine = (event: ZEffectLine): event is ZStatLine =>
  event.kind === 'statChange' || event.kind === 'statLimit'

/**
 * A line Showdown marks `[zeffect]`, which the script gives a `zEffect` only when set; a heal with
 * a move is the one Z-Memento leaves behind.
 */
const isMarked = (event: ScriptEvent): event is ZMarked | EventOf<'statChange'> =>
  MARKED.has(event.kind) &&
  'zEffect' in event &&
  !(event.kind === 'heal' && event.cause !== undefined)

/** Z-Memento's and Z-Parting Shot's mark at the move (`-activate|<user>|healreplacement`). */
const leavesHeal = (event: ScriptEvent): event is EventOf<'effectActivate'> =>
  event.kind === 'effectActivate' && toID(event.effect.name) === 'healreplacement'

/** The stats a status Z-Move raises: @pkmn's `zMove.boost`, or Attack for Z_EFFECT_CURSE. */
function raisedBy(move: string): ReadonlySet<string> {
  const { zMove } = Dex.moves.get(move)
  return new Set(zMove?.effect === 'curse' ? ['atk'] : Object.keys(zMove?.boost ?? {}))
}

/**
 * Whether `event` is a line of the Z effect of `who`, which `boosted` names the stats of: a line
 * Showdown marks `[zeffect]`, Z-Memento's mark, or one of those stats at its limit, which it logs
 * with no mark. Each stat plays once: a second line of a stat in `run` is the move's own (Work Up).
 */
function ofZEffect(
  event: ScriptEvent | undefined,
  who: PokemonRef,
  boosted: ReadonlySet<string>,
  run: readonly ZEffectLine[],
): event is ZEffectLine {
  if (event === undefined || !('who' in event) || !sameMon(event.who, who)) return false
  if (event.kind !== 'statChange' && event.kind !== 'statLimit') {
    return isMarked(event) || leavesHeal(event)
  }
  if (run.some((line) => isStatLine(line) && line.stat === event.stat)) return false
  return event.kind === 'statChange' ? event.zEffect === true : boosted.has(event.stat)
}

/** The Z effect's lines of `who` that Showdown logs after its status Z-Move. */
function zEffectsAfter(who: PokemonRef, move: string, ctx: Context): ZEffectLine[] {
  const boosted = raisedBy(move)
  const run: ZEffectLine[] = []
  let event = ctx.near(2)
  while (ofZEffect(event, who, boosted, run)) {
    run.push(event)
    event = ctx.near(run.length + 2)
  }
  return run
}

/** A Z effect other than a stat line, as `SetZEffect`'s script plays it. */
function playZEffect(event: Exclude<ZEffectLine, ZStatLine>, ctx: Context): void {
  const { line } = event
  const mon = event.who && ctx.mon(event.who)
  if (mon === undefined) return
  if (event.kind === 'heal') {
    bar(event, ctx)
    ctx.print(line, zRestoreHp(mon))
  } else if (event.kind === 'negativeStatReset') {
    restoreStats(event, ctx)
    ctx.print(line, zResetStats(mon))
  } else if (event.kind === 'singleTurn') {
    ctx.print(line, lastsTheTurn(mon, event.effect))
  } else {
    ctx.print(line, event.kind === 'effectStart' ? zBoostCrit(mon) : zHpTrap(mon))
  }
}

/** The stat lines of a Z effect: the all-stats line first, or nothing where no stat can rise. */
function playZStats(
  run: readonly ZStatLine[],
  { who, line }: EventOf<'zPower'>,
  move: string,
  ctx: Context,
): void {
  const allStats = saysAllStatsUp(move)
  if (allStats && !run.some(({ kind }) => kind === 'statChange')) {
    for (const limit of run) ctx.playedAhead.add(limit)
    return
  }
  if (allStats) ctx.print(run[0]?.line ?? line, zAllStatsUp(ctx.mon(who)))
  playStatRun(run, ctx)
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
  playZStats(run.filter(isStatLine), event, move.move, ctx)
  for (const effect of run) {
    if (isStatLine(effect)) continue
    playZEffect(effect, ctx)
    ctx.playedAhead.add(effect)
  }
}

/**
 * Whether `event` is a Z effect its Z-Power played already, so its own handler plays nothing. A
 * marked line that no Z-Power played fails by name.
 */
export function zEffectAhead(event: ScriptEvent, ctx: Context): boolean {
  if (ctx.playedAhead.has(event) && (isMarked(event) || leavesHeal(event))) return true
  if (!isMarked(event)) return false
  const what = event.kind === 'statChange' ? 'raise' : 'line'
  const at = logLineOf(event.line, event.who, ctx.revealed(event.who))
  throw new Gen3Error(`the Z effect's ${what} on ${at} follows no Z-Power`)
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

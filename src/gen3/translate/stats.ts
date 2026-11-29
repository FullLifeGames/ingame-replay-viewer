// Stat changes (plan §6): the expansion plays one arrow animation for the stats a move raises or
// lowers together (`TryPlayStatChangeAnimation`, `battle_stat_change.c`), then says each change.
// A run is the stat changes of one Pokémon in one direction, one right after the other.
// A stat at its limit plays no arrows and says so, one line per stat, as `TryStatChange` walks
// the queue one stat at a time (`B_MSG_STAT_WONT_CHANGE`):
// `IncreaseStat` picks `STRINGID_STATSWONTINCREASE` "{B_SCR_NAME_WITH_PREFIX}'s {B_BUFF1} won't go
// any higher!" and `DecreaseStat` `STRINGID_STATSWONTDECREASE` "… won't go any lower!"
// (`battle_stat_change.c`, `battle_message.c`). Belly Drum plays its arrows like any change, then
// says the maxed Attack, its own message (`B_MSG_STAT_CHANGED_BELLY_DRUM`). Haze resets every
// stage with no stat animation and says so once (`BattleScript_EffectHaze`). White Herb's reset
// raises each lowered stage back to 0 with no arrows, then says it with the item its `-enditem`
// showed (`BattleScript_WhiteHerbRet`). A hit's raise of a Pokémon in a rage then says the rage
// builds (`rage.ts`). A status Z-Move's raises play before its move, from its Z-Power
// (`zmoves.ts`), by the same arrows rule.
import type { BoostID } from '@pkmn/data'

import type { ScriptEvent } from '../../script/events'
import { statChanged, statChangesGone, statWontChange } from '../text/phrases'
import { rageBuilding } from '../text/phrases-effects'
import { loweredStatsReset } from '../text/phrases-items'
import { type Context, type EventOf, sameMon } from './context'
import { usedUpBefore } from './items'
import { buildsRage } from './rage'

type StatChangeEvent = EventOf<'statChange'>

const continues = (event: ScriptEvent | undefined, run: StatChangeEvent) =>
  event?.kind === 'statChange' &&
  sameMon(event.who, run.who) &&
  Math.sign(event.stages) === Math.sign(run.stages)

/** The arrows of a run's change: the first plays them for one stat or several, the rest none. */
const arrowsOf = (first: boolean, more: boolean) => (first ? (more ? 'several' : 'one') : 'none')

function playStat(event: StatChangeEvent, first: boolean, more: boolean, ctx: Context): void {
  const { who, stat, stages, line } = event
  const arrows = arrowsOf(first, more)
  ctx.emit(line, { op: 'stat', side: ctx.activeSide(who), stat, stages, arrows })
  ctx.print(line, statChanged(ctx.mon(who), stat, stages, event.cause))
}

/** A status Z-Move's raise played already, from its Z-Power (`playStatRun`). */
export function statChange(event: StatChangeEvent, ctx: Context): void {
  if (event.zEffect) return
  playStat(event, !continues(ctx.near(-1), event), continues(ctx.near(1), event), ctx)
  if (buildsRage(event, ctx)) ctx.print(event.line, rageBuilding(ctx.mon(event.who)))
}

/** A run known in advance, each change at its own line: a status Z-Move's raises. */
export function playStatRun(run: readonly StatChangeEvent[], ctx: Context): void {
  for (const [at, event] of run.entries()) playStat(event, at === 0, run.length > 1, ctx)
}

export function statLimit(
  { who, stat, direction, line }: EventOf<'statLimit'>,
  ctx: Context,
): void {
  ctx.print(line, statWontChange(ctx.mon(who), stat, direction))
}

export function statReset({ line }: EventOf<'statReset'>, ctx: Context): void {
  ctx.print(line, statChangesGone())
}

export function negativeStatReset(event: EventOf<'negativeStatReset'>, ctx: Context): void {
  const { who, line } = event
  const side = ctx.activeSide(who)
  for (const [stat, stages] of Object.entries(event.restored) as [BoostID, number][]) {
    ctx.emit(line, { op: 'stat', side, stat, stages, arrows: 'none' })
  }
  const item = usedUpBefore(who, ctx)
  if (item !== undefined || event.silent !== true) {
    ctx.print(line, loweredStatsReset(ctx.mon(who), item))
  }
}

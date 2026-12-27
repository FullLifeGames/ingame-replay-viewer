// The battle script to the stream model (plan §6): one handler per event kind, in a table that
// tsc holds complete, so a new kind in the battle script fails the build until it has one.
import type { BattleScript, ScriptEvent } from '../../script/events'
import type { Fallback } from '../fallbacks'
import type { Stream } from '../stream/instructions'
import { ability, closePopUp, inCausePopUp } from './abilities'
import { Context, type EventOf, type Placed } from './context'
import { combine, swap, waiting } from './doubles'
import {
  block,
  copyBoost,
  effectActivate,
  effectEnd,
  effectStart,
  singleMove,
  singleTurn,
} from './effects'
import { closeStream, message, tie, win } from './end'
import { fieldActivate, fieldEnd, fieldStart, sideEnd, sideStart, weather } from './field'
import { formChange, megaEvolve, terastallize } from './forms'
import { showHidden } from './hidden'
import { itemEndOrGem } from './gems'
import { item } from './items'
import type { TranslateOptions } from './held-hp'
import { battleStart, endIntro, player, teamSize, turn } from './intro'
import { hitCount } from './hits'
import { damage, heal, setHp } from './hp'
import { anim, crit, effectiveness, move, ohko, prepare } from './moves'
import { negativeStatReset, statChange, statLimit, statReset } from './stats'
import { cant, cureStatus, cureTeam, status } from './status'
import { faint, replace, switchIn } from './switches'
import { zBroken, zEffectAhead, zPower } from './zmoves'
import { popUpTails } from './pop-up-tail'
import { playWaiting } from './spread'
import { setTerrainFirst } from './terrain'
import { orderSpreads } from './spread-order'
import { tablesOf } from './tables'
import { transform } from './transform'
import { failure, immunity, miss, noTarget } from './unhit'

type Handler<K extends ScriptEvent['kind']> = (event: EventOf<K>, ctx: Context) => void

const HANDLERS = {
  player,
  teamSize,
  battleStart,
  turn,
  switchIn,
  replace,
  faint,
  message,
  win,
  tie,
  move,
  prepare,
  anim,
  cant,
  miss,
  ohko,
  noTarget,
  immune: immunity,
  fail: failure,
  block,
  damage,
  heal,
  setHp,
  status,
  cureStatus,
  cureTeam,
  statChange,
  statLimit,
  statReset,
  negativeStatReset,
  crit,
  effectiveness,
  effectStart,
  effectEnd,
  effectActivate,
  transform,
  formChange,
  terastallize,
  megaEvolve,
  singleTurn,
  singleMove,
  copyBoost,
  weather,
  sideStart,
  sideEnd,
  fieldActivate,
  fieldStart,
  fieldEnd,
  item,
  itemEnd: itemEndOrGem,
  ability,
  hitCount,
  zPower,
  zBroken,
  swap,
  waiting,
  combine,
} satisfies { readonly [K in ScriptEvent['kind']]: Handler<K> }

export interface Translation extends Omit<Stream, 'instructions'> {
  readonly instructions: readonly Placed[]
  /** In line order. */
  readonly fallbacks: readonly Fallback[]
}

export function translate(battle: BattleScript, options?: TranslateOptions): Translation {
  const { script, spreads } = orderSpreads(battle)
  const ctx = new Context(script, spreads, options)
  for (const [index, event] of script.events.entries()) {
    ctx.at = index
    if (event.kind !== 'switchIn') endIntro(ctx)
    closePopUp(event, ctx)
    playWaiting(event, ctx)
    setTerrainFirst(event, ctx)
    const handle = HANDLERS[event.kind] as (event: ScriptEvent, ctx: Context) => void
    if (!ctx.playedWhole.has(event)) {
      inCausePopUp(event, ctx, () => {
        if (!zEffectAhead(event, ctx)) handle(event, ctx)
      })
    }
    showHidden(event, ctx)
  }
  endIntro(ctx)
  closePopUp(undefined, ctx)
  closeStream(ctx)
  const tables = tablesOf(ctx)
  const fallbacks = ctx.fallbacks.toSorted((a, b) => a.line - b.line)
  return { ...tables, instructions: popUpTails(ctx.instructions), fallbacks }
}

// Quark Drive, Protosynthesis and Booster Energy (#197). The log gives an activation of the
// ability and, on the next line, the stat it raises (`-start|…|quarkdriveatk`). The game plays both
// in the ability's pop-up (`BattleScript_QuarkDriveActivates`, `BattleScript_ProtosynthesisActivates`):
// the line of the terrain or the sun, then "was heightened", each after a medium wait. Booster
// Energy's script plays the item first: its pop-up and its animation with no line, then the
// ability's pop-up, "used its Booster Energy to activate" and the same stat line
// (`BattleScript_BoosterEnergy`), and removes the item last. The item's end before the activation
// shows the first two (`usedForNext` in `items.ts`); the activation says the rest and clears the
// item (#228). The two abilities' ends stay as they are (#147).
import { toID } from '@pkmn/dex'

import { raised } from '../../script/details'
import type { ScriptEvent } from '../../script/events'
import type { PokemonRef } from '../../script/types'
import { boosterActivated, paradoxActivated } from '../text/phrases-abilities'
import { statHeightened } from '../text/phrases'
import { hidePopUp, showPopUp } from './abilities'
import { type Context, type EventOf, sameMon } from './context'
import { LINE_WAITS, type LineWait } from './line-wait'

/** The item that starts the two abilities by itself (`[fromitem]`). */
const BOOSTER_ENERGY = 'Booster Energy'

/** The waits of the lines each ability says, by its id: the line of its cause, then the stat's. */
const SCRIPTS: ReadonlyMap<string, { readonly cause: LineWait; readonly heightened: LineWait }> =
  new Map([
    ['quarkdrive', { cause: LINE_WAITS.quarkDrive, heightened: LINE_WAITS.quarkDriveHeightened }],
    [
      'protosynthesis',
      { cause: LINE_WAITS.protosynthesis, heightened: LINE_WAITS.protosynthesisHeightened },
    ],
  ])

/** The same for the activation that Booster Energy makes. */
const BOOSTED = {
  cause: LINE_WAITS.boosterEnergy,
  heightened: LINE_WAITS.boosterEnergyHeightened,
}

/** Whether `event` is an activation of an ability that Booster Energy started on `who`. */
export const startedByItem = (event: ScriptEvent | undefined, who: PokemonRef) =>
  event?.kind === 'effectActivate' &&
  event.fromItem === true &&
  event.who !== undefined &&
  sameMon(event.who, who)

/** The start of the stat the ability raises, if the line after the activation is one. */
function raisedAfter({ who }: EventOf<'effectActivate'>, next: ScriptEvent | undefined) {
  if (next?.kind !== 'effectStart' || who === undefined || !sameMon(next.who, who)) return undefined
  const raise = raised(toID(next.effect.name))
  return raise === undefined || raise.statId === 'hp' ? undefined : { next, stat: raise.statId }
}

/**
 * Whether the line after the item's end in hand starts the scene that clears the item itself,
 * after its last line: `removeitem` comes last in `BattleScript_BoosterEnergy` (#228).
 */
export function holdsItemThroughScene(who: PokemonRef, ctx: Context): boolean {
  const next = ctx.near(1)
  if (next?.kind !== 'effectActivate' || !startedByItem(next, who)) return false
  return SCRIPTS.has(toID(next.effect.name)) && raisedAfter(next, ctx.near(2)) !== undefined
}

/** The item gone, after the scene that it started has said its lines. */
function removeItem(who: PokemonRef, line: number, ctx: Context): void {
  ctx.emit(line, { op: 'item', side: ctx.slotPositionOf(who), slot: who.index, item: 0 })
}

/**
 * The activation of Quark Drive or Protosynthesis, said as its script does inside the pop-up, and
 * whether it was one. The start of the stat after it is part of the script.
 */
export function paradoxActivate(event: EventOf<'effectActivate'>, ctx: Context): boolean {
  const { who, effect, line } = event
  const script = SCRIPTS.get(toID(effect.name))
  const raise = raisedAfter(event, ctx.near(1))
  if (who === undefined || script === undefined || raise === undefined) return false
  const rows = event.fromItem === true ? BOOSTED : script
  const up = showPopUp(ctx, event, who, effect.name)
  const mon = ctx.mon(who)
  const cause =
    event.fromItem === true
      ? boosterActivated(mon, BOOSTER_ENERGY, effect.name)
      : paradoxActivated(mon, effect.name)
  ctx.print(line, cause, rows.cause)
  ctx.print(raise.next.line, statHeightened(mon, raise.stat), rows.heightened)
  ctx.playedAhead.add(raise.next)
  if (event.fromItem === true) removeItem(who, raise.next.line, ctx)
  if (up !== undefined) hidePopUp(ctx, up)
  return true
}

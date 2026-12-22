// The lasting changes that play a script of their own (#203), by the scene the script gives them:
//
// - Primal Reversion (`BattleScript_PrimalReversion`): flushtextbox, the change with
//   B_ANIM_PRIMAL_REVERSION, then "Primal Reversion!" with a long wait. The animation takes its
//   picture from the orb the Pokémon holds and falls back to the Mega one, so ITEM comes first.
// - Ultra Burst (`BattleScript_UltraBurst`): flushtextbox, the light line with a long wait, the
//   change with B_ANIM_ULTRA_BURST, then the completed line.
// - A Tera forme (`BattleScript_TeraFormChange`): the change has no animation and stands between
//   "storing energy" and the Tera animation, which swaps the picture (`forms.ts`).
// - Power Construct (`BattleScript_PowerConstruct`): flushtextbox, the presence line with a short
//   wait, the ability's pop-up, the change with B_ANIM_POWER_CONSTRUCT, then the Complete line with
//   a short wait. The two lines around the pop-up are `leadsPopUp` and `constructed`.
import { Dex, toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Instruction } from '../stream/instructions'
import { itemOf, speciesOf } from '../tables/lookup'
import { bursting, constructing, primalReverted } from '../text/phrases-forms'
import type { Context, EventOf } from './context'
import { LINE_WAITS } from './line-wait'
import { newMaxAhead } from './max-hp'

type FormChange = EventOf<'formChange'>
type Look = Extract<Instruction, { op: 'formChange' }>['look']

const POWER_CONSTRUCT = 'powerconstruct'

/** Whether `event` is Zygarde's Power Construct change, which says a line before its pop-up. */
const isConstruct = (event: ScriptEvent): event is FormChange =>
  event.kind === 'formChange' &&
  event.lasting === true &&
  toID(event.cause?.name ?? '') === POWER_CONSTRUCT

/** The change into the forme of `event`, with the look the ROM draws it with, on its maximum HP. */
export function changeLook(event: FormChange, look: Look, ctx: Context): void {
  const { who, line, species } = event
  const found = speciesOf(species)
  ctx.note(line, found.fallback)
  newMaxAhead(who, ctx)
  ctx.emit(line, {
    op: 'formChange',
    side: ctx.positionOf(who),
    species: found.number,
    look,
    lasting: true,
  })
}

/** The orb the animation reads: the one @pkmn/dex says the forme requires, held before the change. */
function holdOrb(event: FormChange, ctx: Context): void {
  const orb = Dex.species.get(event.species).requiredItem
  if (orb === undefined) return
  const found = itemOf(orb)
  ctx.note(event.line, found.fallback)
  if (found.fallback !== undefined) return
  const { who, line } = event
  ctx.emit(line, { op: 'item', side: ctx.slotPositionOf(who), slot: who.index, item: found.number })
}

function primal(event: FormChange, ctx: Context): void {
  ctx.emit(event.line, { op: 'flushTextBox' })
  holdOrb(event, ctx)
  changeLook(event, 'primal', ctx)
  ctx.print(event.line, primalReverted(ctx.mon(event.who)))
}

function ultraBurst(event: FormChange, ctx: Context): void {
  const [reacting, completed] = bursting(ctx.mon(event.who))
  ctx.emit(event.line, { op: 'flushTextBox' })
  ctx.print(event.line, reacting)
  changeLook(event, 'ultraBurst', ctx)
  ctx.print(event.line, completed)
}

/** The Tera forme with no scene of its own: the one `terastallize` did not play ahead. */
function tera(event: FormChange, ctx: Context): void {
  changeLook(event, 'none', ctx)
}

/** Power Construct's flush and presence line, before the pop-up that the cause opens. */
export function leadsPopUp(event: ScriptEvent, ctx: Context): void {
  if (!isConstruct(event)) return
  const [presence] = constructing(ctx.mon(event.who))
  ctx.emit(event.line, { op: 'flushTextBox' })
  ctx.print(event.line, presence, LINE_WAITS.constructPresence)
}

function construct(event: FormChange, ctx: Context): void {
  const [, completed] = constructing(ctx.mon(event.who))
  changeLook(event, 'powerConstruct', ctx)
  ctx.print(event.line, completed, LINE_WAITS.constructTransformed)
}

/** The scenes by the script's own name: a `scene` of the event, else Power Construct's ability. */
export function sceneOf(
  event: FormChange,
): ((event: FormChange, ctx: Context) => void) | undefined {
  if (event.scene === 'primal') return primal
  if (event.scene === 'ultraBurst') return ultraBurst
  if (event.scene === 'tera') return tera
  return isConstruct(event) ? construct : undefined
}

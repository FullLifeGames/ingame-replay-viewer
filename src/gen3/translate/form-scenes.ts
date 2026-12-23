// The scene each lasting change plays (#171, #203), inside its ability's pop-up, by the script the
// pinned expansion runs for it:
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
//   a short wait. The two lines around the pop-up are `leadsPopUp` and `construct`.
// - Battle Bond (`BattleScript_BattleBondActivatesOnMoveEndAttacker`): "fully charged" with no
//   wait, the change, then "became Ash-Greninja!".
// - Disguise (`BattleScript_BattlerFormChangeDisguise`): `pause B_WAIT_TIME_LONG`, the change with
//   B_ANIM_FORM_CHANGE_DISGUISE, then the busted line, which waits B_WAIT_TIME_SHORT.
// - Ice Face and Tera Shift: flushtextbox, the change, then "transformed!"
//   (`BattleScript_TargetFormChangeWithString`, `BattleScript_BattlerFormChangeWithString`); any
//   other ability plays it too and names the form fallback, since the game runs a scene of its own.
import { Dex, toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { Instruction } from '../stream/instructions'
import { itemOf, speciesOf } from '../tables/lookup'
import { bondLines, disguiseBusted } from '../text/phrases-abilities'
import { formChanged } from '../text/phrases-effects'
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

function battleBond(event: FormChange, ctx: Context): void {
  const [charged, changed] = bondLines(ctx.mon(event.who))
  ctx.print(event.line, charged, LINE_WAITS.bondCharged)
  changeLook(event, 'change', ctx)
  ctx.print(event.line, changed)
}

/**
 * Disguise's pause and its lead (#198): one command, `handleformchange`, stands between the
 * script's `pause B_WAIT_TIME_LONG` and its animation, so the change starts 65 frames after the
 * pause as the game's animation does. `scripts/gen3-disguise-lead.test.ts` holds both to the tree.
 */
export const DISGUISE_WAIT = 'long'
export const DISGUISE_LEAD = 0

function disguise(event: FormChange, ctx: Context): void {
  ctx.emit(event.line, { op: 'pause', wait: DISGUISE_WAIT, lead: DISGUISE_LEAD })
  changeLook(event, 'disguise', ctx)
  ctx.print(event.line, disguiseBusted(ctx.mon(event.who)), LINE_WAITS.disguiseBusted)
}

/**
 * The change with "transformed!", as Ice Face's script (`BattleScript_TargetFormChangeWithString`)
 * and Tera Shift's (`BattleScript_BattlerFormChangeWithString`) play it; they differ in a pause.
 */
function transformed(event: FormChange, ctx: Context): void {
  ctx.emit(event.line, { op: 'flushTextBox' })
  changeLook(event, 'change', ctx)
  ctx.print(event.line, formChanged(ctx.mon(event.who)))
}

/** An ability with a scene of the game's own that does not play, which the list names. */
function otherScene(event: FormChange, ctx: Context): void {
  const { line, species } = event
  const ability = event.cause?.name ?? ''
  const detail = `${species} through ${ability}: the game's own scene for it does not play, and the change shows with "transformed!"`
  ctx.note(line, { kind: 'form', detail })
  transformed(event, ctx)
}

/** The scenes, by the script's own name for one, else by the ability's id. */
const SCENES: Readonly<Record<string, (event: FormChange, ctx: Context) => void>> = {
  primal,
  ultraBurst,
  tera,
  powerconstruct: construct,
  battlebond: battleBond,
  disguise,
  iceface: transformed,
  terashift: transformed,
}

/** The scene a lasting change plays. */
export function sceneOf(event: FormChange): (event: FormChange, ctx: Context) => void {
  return SCENES[event.scene ?? toID(event.cause?.name ?? '')] ?? otherScene
}

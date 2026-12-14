// Lasting form changes (#171): Showdown's `|detailschange|` other than a Mega's, with the ability
// that makes it. FORM_CHANGE marks the form lasting, and the ROM keeps it with the party slot. Each
// plays the script the pinned expansion runs for its ability, inside the ability's pop-up:
//
// - Battle Bond (`BattleScript_BattleBondActivatesOnMoveEndAttacker`): "fully charged" with no
//   wait, the change, then "became Ash-Greninja!".
// - Disguise (`BattleScript_BattlerFormChangeDisguise`): `pause B_WAIT_TIME_LONG`, the change with
//   B_ANIM_FORM_CHANGE_DISGUISE, then the busted line, which waits B_WAIT_TIME_SHORT.
// - Ice Face and Tera Shift: flushtextbox, the change, then "transformed!"
//   (`BattleScript_TargetFormChangeWithString`, `BattleScript_BattlerFormChangeWithString`); any
//   other ability plays it too and names the form fallback, since the game runs a scene of its own.
// - The Primal Reversion, Ultra Burst, Power Construct and the Tera formes run theirs in
//   `form-scenes.ts` (#203).
//
// A change right before its Pokémon's own switch-out (Palafin-Hero) is the game's change at the
// switch-out (FORM_CHANGE_BATTLE_SWITCH), which runs no script: no look, no pop-up, no line.
//
// Showdown logs the ability's activation (Battle Bond, Ice Face) or block (Disguise) before the
// change, with the hit's lines between. That activation says nothing of its own and keeps the
// move's animation: the change says it.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import { bondLines, disguiseBusted } from '../text/phrases-abilities'
import { formChanged } from '../text/phrases-effects'
import { type Context, type EventOf, sameMon } from './context'
import { changeLook, sceneOf } from './form-scenes'
import { LINE_WAITS } from './line-wait'

type FormChange = EventOf<'formChange'>

/** The events that end the look for the change an activation leads into. */
const PAST: ReadonlySet<ScriptEvent['kind']> = new Set(['move', 'turn', 'switchIn'])

/** Whether `event` is the lasting change of `lead`'s holder by `lead`'s ability. */
function changesBy(event: ScriptEvent, lead: EventOf<'effectActivate' | 'block'>): boolean {
  if (event.kind !== 'formChange' || event.lasting !== true || lead.who === undefined) return false
  return sameMon(event.who, lead.who) && toID(event.cause?.name ?? '') === toID(lead.effect.name)
}

/**
 * Whether the event `offset` places from the one in hand, an ability's activation or block, leads
 * into its holder's lasting change by that ability before the next move, switch or turn.
 */
export function leadsIntoForm(ctx: Context, offset = 0): boolean {
  const lead = ctx.near(offset)
  if (lead?.kind !== 'effectActivate' && lead?.kind !== 'block') return false
  if (lead.effect.kind !== 'ability') return false
  let at = offset + 1
  for (let next = ctx.near(at); next !== undefined && !PAST.has(next.kind); next = ctx.near(++at)) {
    if (changesBy(next, lead)) return true
  }
  return false
}

/** Whether `event` is a lasting change right before its Pokémon's own switch-out. */
export function changesAsItLeaves(event: ScriptEvent, ctx: Context): boolean {
  if (event.kind !== 'formChange' || event.lasting !== true) return false
  const next = ctx.near(1)
  return (
    next?.kind === 'switchIn' && next.replaces !== undefined && sameMon(next.replaces, event.who)
  )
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

/** The scenes of their own, by the ability's id. */
const SCENES: Readonly<Record<string, (event: FormChange, ctx: Context) => void>> = {
  battlebond: battleBond,
  disguise,
}

/**
 * The abilities whose script is this one: Ice Face's (`BattleScript_TargetFormChangeWithString`)
 * and Tera Shift's (`BattleScript_BattlerFormChangeWithString`), which only differ in a pause.
 */
const TRANSFORMS: ReadonlySet<string> = new Set(['iceface', 'terashift'])

/** The change with "transformed!", as Ice Face's script plays it. */
function transformed(event: FormChange, ctx: Context): void {
  const { line, species } = event
  const ability = event.cause?.name ?? ''
  if (!TRANSFORMS.has(toID(ability))) {
    const detail = `${species} through ${ability}: the game's own scene for it does not play, and the change shows with "transformed!"`
    ctx.note(line, { kind: 'form', detail })
  }
  ctx.emit(line, { op: 'flushTextBox' })
  changeLook(event, 'change', ctx)
  ctx.print(line, formChanged(ctx.mon(event.who)))
}

/** A lasting change, in the scene of its ability. */
export function lastingFormChange(event: FormChange, ctx: Context): void {
  if (changesAsItLeaves(event, ctx)) {
    changeLook(event, 'none', ctx)
    return
  }
  const scene = sceneOf(event) ?? SCENES[toID(event.cause?.name ?? '')] ?? transformed
  scene(event, ctx)
}

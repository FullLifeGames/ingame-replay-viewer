// Lasting form changes (#171): Showdown's `|detailschange|` other than a Mega's, with the ability
// that makes it. FORM_CHANGE marks the form lasting, and the ROM keeps it with the party slot. The
// scene each plays is in `form-scenes.ts`.
//
// A change right before its Pokémon's own switch-out (Palafin-Hero) is the game's change at the
// switch-out (FORM_CHANGE_BATTLE_SWITCH), which runs no script: no look, no pop-up, no line.
//
// Showdown logs the ability's activation (Battle Bond, Ice Face) or block (Disguise) before the
// change, with the hit's lines between. That activation says nothing of its own and keeps the
// move's animation: the change says it.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import { type Context, type EventOf, sameMon } from './context'
import { changeLook, sceneOf } from './form-scenes'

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

/** A lasting change, in the scene of its ability. */
export function lastingFormChange(event: FormChange, ctx: Context): void {
  if (changesAsItLeaves(event, ctx)) {
    changeLook(event, 'none', ctx)
    return
  }
  sceneOf(event)(event, ctx)
}

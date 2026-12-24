// The two ability scripts of the pinned expansion that do more than a pop-up and a line (#240).
// `BattleScript_ToxicDebrisActivates` opens the pop-up, pauses and lays the spikes, whose line
// stands inside the pop-up. `BattleScript_EmergencyExit` (Wimp Out's too) pauses before its pop-up
// (`pop-up-wait.ts`) and after it, then takes the holder back to its ball with no line. The slide
// off the screen between them (`B_ANIM_SLIDE_OFFSCREEN` in `BattleScript_EmergencyExit`) stays
// out, since ANIM has no value for it.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PokemonRef } from '../../script/types'
import type { Wait } from '../stream/instructions'
import { hidePopUp, showPopUp } from './abilities'
import { type Context, type EventOf, sameMon } from './context'
import { sideStart } from './field'

const TOXIC_DEBRIS = 'toxicdebris'
const TOXIC_SPIKES = 'toxicspikes'
const EXITS: ReadonlySet<string> = new Set(['emergencyexit', 'wimpout'])

/**
 * The pause each script makes behind its pop-up; `scripts/gen3-line-pauses.test.ts` holds both to
 * the pinned tree.
 */
export const TOXIC_DEBRIS_PAUSE: { readonly script: string; readonly wait: Wait } = {
  script: 'BattleScript_ToxicDebrisActivates',
  wait: 'short',
}
export const EXIT_PAUSE: { readonly script: string; readonly wait: Wait } = {
  script: 'BattleScript_EmergencyExit',
  wait: 'long',
}

type Activate = EventOf<'effectActivate'>

/** The spikes that Toxic Debris of `who` laid: the side start right behind, on the other side. */
const spikesOf = (next: ScriptEvent | undefined, who: PokemonRef) =>
  next?.kind === 'sideStart' && next.side !== who.side && toID(next.condition.name) === TOXIC_SPIKES
    ? next
    : undefined

function toxicDebris(event: Activate, who: PokemonRef, ctx: Context): void {
  const up = showPopUp(ctx, event, who, event.effect.name)
  ctx.emit(event.line, { op: 'pause', wait: TOXIC_DEBRIS_PAUSE.wait, lead: 0 })
  const spikes = spikesOf(ctx.near(1), who)
  if (spikes !== undefined) {
    sideStart(spikes, ctx)
    ctx.playedWhole.add(spikes)
  }
  if (up !== undefined) hidePopUp(ctx, up)
}

function exit(event: Activate, who: PokemonRef, ctx: Context): void {
  const up = showPopUp(ctx, event, who, event.effect.name)
  if (up === undefined) return
  ctx.emit(event.line, { op: 'pause', wait: EXIT_PAUSE.wait, lead: 0 })
  hidePopUp(ctx, up)
}

/** Plays an activation of one of the two abilities; false for any other. */
export function abilityScript(event: Activate, ctx: Context): boolean {
  const { who, effect } = event
  const id = toID(effect.name)
  if (who === undefined || (id !== TOXIC_DEBRIS && !EXITS.has(id))) return false
  if (id === TOXIC_DEBRIS) toxicDebris(event, who, ctx)
  else exit(event, who, ctx)
  return true
}

/**
 * Whether Emergency Exit or Wimp Out took `who` back in this turn, before the switch in hand: the
 * switch then says no line. A later switch of the same Pokémon speaks again.
 */
export function exitedBefore(who: PokemonRef, ctx: Context): boolean {
  for (const event of ctx.script.events.slice(0, ctx.at).toReversed()) {
    if (event.kind === 'turn' || (event.kind === 'switchIn' && sameMon(event.replaces, who))) {
      return false
    }
    if (event.kind !== 'effectActivate' || event.effect.kind !== 'ability') continue
    if (EXITS.has(toID(event.effect.name)) && sameMon(event.who, who)) return true
  }
  return false
}

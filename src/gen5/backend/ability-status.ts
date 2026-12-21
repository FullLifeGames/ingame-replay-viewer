// The server's sequences of a status that an ability gives (#224): Static, Flame Body, Poison
// Point and Effect Spore as their holder is touched, Poison Touch as its holder touches, and
// Synchronize, each in the order pokebw2's src/battle/handler/ability_handlers.c and
// src/battle/btl_server_flow.c put it into the queue. Whatever ability of @pkmn's Gen 5 data the
// log names as a status's cause plays; two names alone stand here, for a line and an activation of
// their own.
// The holder's pop-up stays open for the status's whole run: ServerControl_AddCondition answers
// the status with the Synchronize it wakes (ServerEvent_ConditionConfirmed) and then with the
// berry that cures it (ServerControl_CheckItemReaction), all before the pop-up goes out. So the
// run's last event closes the pop-up, and one event can close two. effects.ts asks these sequences
// before status.ts', which plays the same status or cure without the pop-up's end. Pure: every
// number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PlacedRef, PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { Action } from './blocks.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { type EffectScene, message, type Sequences } from './effect-scene.ts'
import { isSafeguard } from './field.ts'
import { sameRef } from './hits.ts'
import { eatenBefore, STATUS_BERRIES } from './items.ts'
import { GEN5_LINES, type Gen5Line } from './lines.ts'
import { causeId, effectId } from './names.ts'
import type { EventOf } from './rules.ts'
import { ADD_LINES, addCondition, STATUS_SEQUENCES } from './status.ts'

/** The line of an ability whose handler hands over one of its own (HandlerPoisonTouch), by
 * @pkmn's ability ID; every other status has GetConditionAddMessage's. */
export const OWN_LINES: Readonly<Partial<Record<string, Gen5Line>>> = {
  poisontouch: LINES.poisonedIt,
}

/** The ability whose status the log announces by an `-activate` line (HandlerSynchronize). */
export const SYNCHRONIZE = 'synchronize'

/** The line AddConditionCheckFailStandard puts for a status that is there already, by the status
 * the log names. */
const PRESENT_LINES: Readonly<Partial<Record<string, Gen5Line>>> = {
  psn: LINES.alreadyPoisoned,
  tox: LINES.alreadyPoisoned,
  brn: LINES.alreadyBurned,
  par: LINES.alreadyParalyzed,
}

/** Synchronize's activation, which names its holder. */
type Activation = EventOf<'effectActivate'> & { readonly who: PlacedRef }

const isActivation = (event: ScriptEvent | undefined): event is Activation =>
  event?.kind === 'effectActivate' &&
  event.who !== undefined &&
  causeId('ability', event.effect) === SYNCHRONIZE

/** Whether `event` is a status that names the ability it came by. */
const isByAbility = (event: ScriptEvent | undefined): event is EventOf<'status'> =>
  event?.kind === 'status' && causeId('ability', event.cause) !== undefined

/** Whether `event` is the status that `activation` gives back: one with no cause, on another
 * Pokémon than the holder. */
const isGivenBack = (
  activation: Activation,
  event: ScriptEvent | undefined,
): event is EventOf<'status'> =>
  event?.kind === 'status' && event.cause === undefined && !sameRef(event.who, activation.who)

/** The line of a status that stands in the way: the same one, or another one, for which the log
 * names the holder of `activation` and no status. */
function presentLine(activation: Activation, { effect, who }: EventOf<'fail'>) {
  if (effect !== undefined) return PRESENT_LINES[effect.name]
  return sameRef(who, activation.who) ? GEN5_LINES.failed : undefined
}

/** The line of a refusal that ends `activation`'s run, or undefined for any other event: a side's
 * Safeguard (HandlerSideSafeguardFixFail), the type that keeps the status off, or a status there
 * already. A refusal by an ability, which opens a pop-up of its own, has no line here. */
function refusalLine(activation: Activation, event: ScriptEvent | undefined): Gen5Line | undefined {
  if (event === undefined) return undefined
  if (isSafeguard(event)) return LINES.safeguardBlocked
  if (event.kind === 'fail' && event.cause === undefined) return presentLine(activation, event)
  const byType = event.kind === 'immune' && event.cause === undefined && event.effect === undefined
  return byType ? GEN5_LINES.doesNotAffect : undefined
}

/** Whether the event at `at` is the cure of `who` by a berry of STATUS_BERRIES that it ate on the
 * line before. */
function isBerryCure(action: Action, at: number, who: PokemonRef): boolean {
  const cure = action[at]
  if (cure?.kind !== 'cureStatus' || cure.msg !== true || !sameRef(cure.who, who)) return false
  const eaten = eatenBefore({ events: action, at }, who)
  return eaten !== undefined && STATUS_BERRIES.has(effectId('item', eaten.item) ?? '')
}

/** The last event of what the status of `who` at `at` sets off: the Synchronize it wakes, then
 * the berry that cures it. */
function reactionsEnd(action: Action, at: number, who: PokemonRef): number {
  const woken = action[at + 1]
  const end = isActivation(woken) && sameRef(woken.who, who) ? runEnd(action, at + 1) : at
  return isBerryCure(action, end + 2, who) ? end + 2 : end
}

/** The last event of the run that opens a pop-up at `at`: a status by an ability with what it sets
 * off, or Synchronize's activation with the status it gives back or its refusal, if one plays. */
function runEnd(action: Action, at: number): number {
  const [event, next] = [action[at], action[at + 1]]
  if (isByAbility(event)) return reactionsEnd(action, at, event.who)
  if (!isActivation(event)) return at
  if (isGivenBack(event, next)) return reactionsEnd(action, at + 1, next.who)
  return refusalLine(event, next) === undefined ? at : at + 1
}

/** The Pokémon whose pop-up opens at `event`, if one does. */
function holderOf(event: ScriptEvent): PokemonRef | undefined {
  if (isByAbility(event)) return event.source
  return isActivation(event) ? event.who : undefined
}

/** Whether the event of `action` at `at` stands in a run that opens a pop-up, which
 * ServerControl_DamageMultiHit's loop holds between two hits (multi-hit.ts). */
export const inRun = (action: Action, at: number): boolean =>
  action
    .slice(0, at + 1)
    .some((event, start) => holderOf(event) !== undefined && runEnd(action, start) >= at)

/** The holder of the Synchronize in `action` whose status fails on a Pokémon that has another one.
 * Showdown then marks the line of the move that set it off `[still]` and drops its target, though
 * the game showed the move before it reached the ability, so moves.ts and move-open.ts play it at
 * this Pokémon. */
export function bareFailureHolder(action: Action): PlacedRef | undefined {
  const found = action.find(
    (event, at): event is Activation =>
      isActivation(event) && refusalLine(event, action[at + 1]) === GEN5_LINES.failed,
  )
  return found?.who
}

/** The ends of the pop-ups whose runs end at the scene's event, the last one opened first. */
function popupsOut({ action, index, state }: EffectScene): ServerCommand[] {
  return action
    .slice(0, index + 1)
    .flatMap((event, at) => {
      const holder = holderOf(event)
      const place = holder && state.inPlace(holder)
      if (place === undefined || runEnd(action, at) !== index) return []
      return [{ command: 'SC_ABILITY_POPUP_OUT', args: [place.monId] }]
    })
    .toReversed()
}

/** A status by an ability (BattleHandler_AddCondition with its pop-up): the holder's pop-up, the
 * condition with its line, and the pop-up's end where nothing follows in its run. */
function byAbility(scene: EffectScene, event: EventOf<'status'>): ServerCommand[] | undefined {
  const who = scene.state.inPlace(event.who)
  const holder = event.source && scene.state.inPlace(event.source)
  if (who === undefined || holder === undefined) return undefined
  const line = OWN_LINES[causeId('ability', event.cause) ?? ''] ?? ADD_LINES[event.status]
  return [
    { command: 'SC_ABILITY_POPUP_IN', args: [holder.monId] },
    ...addCondition(scene, event, who, message(scene, line, [who.monId])),
    ...popupsOut(scene),
  ]
}

/** `commands` with the ends of the pop-ups whose runs end here; undefined where none does. */
function closing(
  scene: EffectScene,
  commands: ServerCommand[] | undefined,
): ServerCommand[] | undefined {
  const ends = popupsOut(scene)
  return commands && ends.length > 0 ? [...commands, ...ends] : undefined
}

/** Synchronize's activation: the holder's pop-up, which closes at once where the log shows no
 * status given back and no refusal that plays. */
function activation(scene: EffectScene, event: EventOf<'effectActivate'>) {
  const holder = isActivation(event) ? scene.state.inPlace(event.who) : undefined
  if (holder === undefined) return undefined
  return [{ command: 'SC_ABILITY_POPUP_IN', args: [holder.monId] }, ...popupsOut(scene)]
}

/** A refusal at the end of Synchronize's run: AddConditionCheckFailStandard's line or Safeguard's,
 * then the pop-up's end. Any other failure, immunity or block has no sequence here. */
function refusal(scene: EffectScene, event: EventOf<'immune' | 'fail' | 'block'>) {
  const before = scene.action[scene.index - 1]
  const line = isActivation(before) ? refusalLine(before, event) : undefined
  const who = scene.state.inPlace(event.who)
  if (line === undefined || who === undefined) return undefined
  const args = line.bank === 'set' ? [who.monId] : []
  return closing(scene, [message(scene, line, args)])
}

/** The sequences of an ability's status by the kind of event they write. */
export const ABILITY_STATUS_SEQUENCES = {
  status: (scene, event) =>
    isByAbility(event)
      ? byAbility(scene, event)
      : closing(scene, STATUS_SEQUENCES.status(scene, event)),
  cureStatus: (scene, event) => closing(scene, STATUS_SEQUENCES.cureStatus(scene, event)),
  effectActivate: activation,
  immune: refusal,
  fail: refusal,
  block: refusal,
} as const satisfies Sequences

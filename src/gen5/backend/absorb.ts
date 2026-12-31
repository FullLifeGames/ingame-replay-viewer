// The server's sequences of a move that an ability takes in (#142, plan §1.6), each in the order
// pokebw2's src/battle/handler/ability_handlers.c and src/battle/btl_server_flow.c put it into
// the queue. ServerControl_RemoveNoEffectTargets fires BTL_EVENT_CHECK_NO_EFFECT_3 for each
// target; a handler there that sets the no-effect flag takes the target out, and with no target
// left the move's reserved SC_MOVE_ANIM stays empty (moves.ts asks `absorbs`). The abilities with
// a handler there come from bw2.json (`effects.noEffectAbilities`). Their sequences:
// - a heal (CommonTypeRecoverHP: Water Absorb, Volt Absorb, Dry Skin): BattleHandler_RecoverHP
//   with the pop-up, ServerControl_RecoverHPCore and the handler's line;
// - a raise (CommonTypeNoEffectRankUp: Storm Drain, Lightning Rod, Motor Drive, Sap Sipper):
//   BattleHandler_StatChange with the pop-up around ServerDisplay_StatChange;
// - Flash Fire's start (HandlerFlashFireCheckNoEffect): the pop-up, its line and the condition
//   flag (BTL_HANDLER_SET_CONTINUE_FLAG);
// - each of them at full HP, at the stat's limit or with the flag set, and Soundproof, Wonder
//   Guard and Oblivious: a BTL_HANDLER_MESSAGE with the pop-up and the doesn't-affect line,
//   which Showdown logs as an immunity from the ability;
// - Trick or Switcheroo into Sticky Hold (HandlerStickyHoldNoEffect): the same message;
// - Knock Off's hit on Sticky Hold, which is no no-effect: the hit plays, and
//   HandlerStickyHoldReaction (BTL_EVENT_ITEM_SET_FAILED) sets the line that the item cannot be
//   stolen inside the pop-up.
// - Telepathy (HandlerTelepathy, #225): an ally's damaging move, which only a battle of more than
//   one Pokémon a side has, meets a BTL_HANDLER_MESSAGE with the pop-up and the holder's line.
// Lightning Rod and Storm Drain also draw a move to their holder (#225). HandlerLightningRodStart,
// which serves both, says so inside the pop-up (BTL_EVENT_MOVE_EXECUTE_START), after the move's
// line and before any target is taken out; the log's line of the draw stands between the move and
// what it meets, so the readers of that event skip it. Pure: every number of the game comes in
// from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { Effect, PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { InPlace } from './battle-state.ts'
import { GEN5_DOUBLES_LINES } from './doubles-lines.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { type EffectScene, inPopup, message, recoverHp, type Sequences } from './effect-scene.ts'
import { sameRef } from './hits.ts'
import { constantMatches, effectId, gen5, gen5Ability } from './names.ts'
import type { EventOf } from './rules.ts'
import { aimsAt } from './spread.ts'
import { STAT_SEQUENCES } from './stats.ts'

const abilityOf = (effect: Effect | undefined) =>
  effect?.kind === 'ability' ? effect.name : undefined

/** The abilities that draw a move to their holder, by @pkmn's ability ID. */
export const DRAWS: ReadonlySet<string> = new Set(['lightningrod', 'stormdrain'])

/** Whether `event` is the line of a holder of DRAWS that drew a move. */
const isDraw = (event: ScriptEvent | undefined): event is EventOf<'effectActivate'> =>
  event?.kind === 'effectActivate' && DRAWS.has(effectId('ability', abilityOf(event.effect)) ?? '')

/** The event that the move opening `action` meets first: the one after its line, or after the line
 * of a holder that drew it. */
export const metFirst = (action: readonly ScriptEvent[]): ScriptEvent | undefined =>
  action[isDraw(action[1]) ? 2 : 1]

/** Whether `ability` is Telepathy. */
const isTelepathy = (ability: string | undefined) => effectId('ability', ability) === 'telepathy'

/** An event that names an ability of `who` taking a move in. */
interface Taking {
  readonly who: PokemonRef
  readonly ability: string | undefined
}

/** The ability an event names as one that takes a move in: a heal's or an immunity's cause, an
 * ability's raise (`-ability|…|boost`), an ability's start (Flash Fire's `-start`) or Telepathy's
 * block. */
function taking(event: ScriptEvent | undefined): Taking | undefined {
  if (event?.kind === 'heal' || event?.kind === 'immune') {
    return { who: event.who, ability: abilityOf(event.cause) }
  }
  if (event?.kind === 'ability') {
    return { who: event.who, ability: event.detail === 'boost' ? event.ability : undefined }
  }
  return event && takingEffect(event)
}

/** The ability that takes a move in as an event names it by its effect: Flash Fire's start or
 * Telepathy's block. */
function takingEffect(event: ScriptEvent): Taking | undefined {
  if (event.kind !== 'effectStart' && event.kind !== 'block') return undefined
  const ability = abilityOf(event.effect)
  const takes = event.kind === 'effectStart' || isTelepathy(ability)
  return takes ? { who: event.who, ability } : undefined
}

/** Whether `ability` has a handler at BTL_EVENT_CHECK_NO_EFFECT_3. */
const atNoEffect = (abilities: readonly string[], ability: string | undefined) =>
  ability !== undefined && abilities.some((constant) => constantMatches(constant, ability))

/** The Pokémon whose ability `next`, the event that `move` meets first, names as one that takes the
 * move in, when the move aims at it (spread.ts): ServerControl_RemoveNoEffectTargets took it
 * out. */
function takenBy(
  move: EventOf<'move'>,
  next: ScriptEvent | undefined,
  abilities: readonly string[],
): PokemonRef | undefined {
  const event = taking(next)
  if (event === undefined || !atNoEffect(abilities, event.ability)) return undefined
  return aimsAt(move, event.who) ? event.who : undefined
}

/** Whether `next`, the event that `move` meets first, shows an ability of the move's target that
 * takes the move in. */
export const absorbs = (
  move: EventOf<'move'>,
  next: ScriptEvent | undefined,
  abilities: readonly string[],
): boolean => takenBy(move, next, abilities) !== undefined

/** The holder in place of the ability that `event` names, when it takes in the move at the
 * action's index `moveAt`, the draw's line aside, or the spread move that opens the action: its
 * removals follow one another before its hits (#167). */
function holderOf(scene: EffectScene, event: ScriptEvent, moveAt: number): InPlace | undefined {
  const [first] = scene.action
  const before = isDraw(scene.action[moveAt]) ? moveAt - 1 : moveAt
  const move = first?.kind === 'move' && first.spread !== undefined ? first : scene.action[before]
  const who =
    move?.kind === 'move'
      ? takenBy(move, event, scene.numbers.effects.noEffectAbilities)
      : undefined
  return who && scene.state.inPlace(who)
}

/** The doesn't-affect line inside the holder's pop-up (BattleHandler_Message with the pop-up). */
const noEffect = (scene: EffectScene, holder: InPlace, ability?: number) =>
  inPopup(holder.monId, [message(scene, LINES.noEffect, [holder.monId])], ability)

/** The one ability here that no line of the log names. */
const STICKY_HOLD = 'Sticky Hold'

/** Whether the species `name` can hold Sticky Hold, by @pkmn's Gen 5 data. */
function canHoldStickyHold(name: string): boolean {
  const entry = gen5.species.get(name)
  if (entry === undefined) return false
  const { 0: first, 1: second, H: hidden } = entry.abilities
  const sticky = effectId('ability', STICKY_HOLD)
  return [first, second, hidden].some((one) => effectId('ability', one) === sticky)
}

/** Trick or Switcheroo into Sticky Hold: Showdown's immunity with no cause on the move's target
 * (Trick's onTryImmunity), whose species can hold Sticky Hold, after a move that
 * HandlerStickyHoldNoEffect takes out (effects.stickyHoldMoves). */
function stickyHoldTrick(scene: EffectScene, event: EventOf<'immune'>): InPlace | undefined {
  const move = scene.action[scene.index - 1]
  if (move?.kind !== 'move' || event.cause !== undefined) return undefined
  const { noEffectAbilities, stickyHoldMoves } = scene.numbers.effects
  const named = atNoEffect(noEffectAbilities, STICKY_HOLD)
  const holds = named && canHoldStickyHold(scene.state.speciesOf(event.who))
  const taken = stickyHoldMoves.some((constant) => constantMatches(constant, move.move))
  return taken && holds && sameRef(event.who, move.target)
    ? scene.state.inPlace(event.who)
    : undefined
}

/** An immunity from an ability that takes the move in, or Trick's into Sticky Hold. */
function immune(scene: EffectScene, event: EventOf<'immune'>): ServerCommand[] | undefined {
  const holder = holderOf(scene, event, scene.index - 1)
  if (holder) return noEffect(scene, holder)
  const sticky = stickyHoldTrick(scene, event)
  return sticky && noEffect(scene, sticky, gen5Ability(STICKY_HOLD))
}

/** CommonTypeRecoverHP's heal: the pop-up, ServerControl_RecoverHPCore's effect, HP and gauge,
 * then the handler's line. */
function heal(scene: EffectScene, event: EventOf<'heal'>): ServerCommand[] | undefined {
  const holder = holderOf(scene, event, scene.index - 1)
  return (
    holder &&
    inPopup(holder.monId, [
      ...recoverHp(scene, event.who, event.hp, holder),
      message(scene, LINES.absorbHeal, [holder.monId]),
    ])
  )
}

/** CommonTypeNoEffectRankUp's raise opens the pop-up at the ability's line; the raise after it
 * closes it. */
function ability(scene: EffectScene, event: EventOf<'ability'>): ServerCommand[] | undefined {
  const holder = holderOf(scene, event, scene.index - 1)
  return holder && [{ command: 'SC_ABILITY_POPUP_IN', args: [holder.monId] }]
}

/** The raise after an absorbing ability's line: ServerDisplay_StatChange's commands, then the
 * pop-up's end. */
function statChange(scene: EffectScene, event: EventOf<'statChange'>) {
  const opened = scene.action[scene.index - 1]
  if (opened?.kind !== 'ability' || !sameRef(opened.who, event.who)) return undefined
  const holder = holderOf(scene, opened, scene.index - 2)
  const raise = holder && STAT_SEQUENCES.statChange(scene, event)
  return holder && raise && [...raise, { command: 'SC_ABILITY_POPUP_OUT', args: [holder.monId] }]
}

/** HandlerFlashFireCheckNoEffect with the flag not yet set: its line and the condition flag
 * inside the pop-up. */
function effectStart(scene: EffectScene, event: EventOf<'effectStart'>) {
  const holder = holderOf(scene, event, scene.index - 1)
  if (holder === undefined || effectId('ability', event.effect.name) !== 'flashfire') {
    return undefined
  }
  const flag = scene.numbers.effects.flashFireFlag
  return inPopup(holder.monId, [
    message(scene, LINES.flashFire, [holder.monId]),
    { command: 'SC_OP_SET_CONDITION_FLAG', args: [holder.monId, flag] },
  ])
}

/** HandlerLightningRodStart: the pop-up of the holder that drew the move, with its line. */
function effectActivate(scene: EffectScene, event: EventOf<'effectActivate'>) {
  const move = scene.action[scene.index - 1]
  if (move?.kind !== 'move' || !isDraw(event) || event.who === undefined) return undefined
  const holder = aimsAt(move, event.who) ? scene.state.inPlace(event.who) : undefined
  return (
    holder && inPopup(holder.monId, [message(scene, GEN5_DOUBLES_LINES.drewAttack, [holder.monId])])
  )
}

/** HandlerTelepathy: the holder's line inside its pop-up. */
function telepathy(scene: EffectScene, event: EventOf<'block'>): ServerCommand[] | undefined {
  const holder = holderOf(scene, event, scene.index - 1)
  if (holder === undefined || !isTelepathy(abilityOf(event.effect))) return undefined
  return inPopup(holder.monId, [message(scene, GEN5_DOUBLES_LINES.telepathy, [holder.monId])])
}

/** HandlerStickyHoldReaction after Knock Off's hit on its holder: the line that the item cannot
 * be stolen inside the pop-up. Knock Off stays named here: no handler of pokebw2 names
 * MOVE_KNOCK_OFF. HandlerStickyHoldReaction runs at BTL_EVENT_ITEM_SET_FAILED, which
 * ServerEvent_ItemSetFailed fires for any item set that fails, Knock Off's among them. */
function stickyHold(scene: EffectScene, event: EventOf<'block'>): ServerCommand[] | undefined {
  const move = scene.action.slice(0, scene.index).findLast((one) => one.kind === 'move')
  if (move?.kind !== 'move' || effectId('move', move.move) !== 'knockoff') return undefined
  const sticky = effectId('ability', abilityOf(event.effect)) === 'stickyhold'
  const holder = scene.state.inPlace(event.who)
  if (!sticky || holder === undefined || !sameRef(event.who, move.target)) return undefined
  return inPopup(holder.monId, [message(scene, LINES.itemCannotBeStolen, [holder.monId])])
}

/** The sequences of the abilities that take a move in or draw it, and Sticky Hold's, by the kind of
 * event they write. */
export const ABSORB_SEQUENCES = {
  heal,
  immune,
  ability,
  statChange,
  effectStart,
  effectActivate,
  block: (scene, event) => telepathy(scene, event) ?? stickyHold(scene, event),
} as const satisfies Sequences

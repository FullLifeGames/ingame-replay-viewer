// The server's sequences of the conditions that Gen 2's test replays hold (#162): Perish Song as it
// is sung, its count at each turn's end and its count of 0, Mean Look's trap, and Destiny Bond as
// its user readies it and as it takes the attacker down; and Encore and Taunt as they start and
// end, and the move that Taunt stops. Each stands in the order pokebw2's
// src/battle/btl_server_flow.c, src/battle/handler/move_handlers.c and
// src/battle/handler/condition_effects.c put it into the queue; a count of 0 faints its Pokémon at
// once, and the log's faint writes nothing (faints.ts). Pure: every number of the game comes in
// from build/gen5/bw2.json.
import type { ServerCommand } from '../server-cmd.ts'
import type { InPlace, Standing } from './battle-state.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { conditionOp, type EffectScene, message, type Sequences } from './effect-scene.ts'
import { faintPokemon, isDestinyBondTaking, isPerishEnd } from './faints.ts'
import { sameRef } from './hits.ts'
import { causeId, effectId, gen5Move } from './names.ts'
import type { EventOf } from './rules.ts'
import { faintClear, trapMove } from './traps.ts'
import { type Counted, cureBeforeEnd } from './turn-check.ts'

/** Perish Song, by @pkmn's Gen 5 move ID. */
const PERISH_SONG: ReadonlySet<string> = new Set(['perishsong'])

/** The count of Perish Song an effect names (`perish3` to `perish0`), or undefined. */
function perishCount(name: string): number | undefined {
  const count = /^perish([0-3])$/.exec(name)?.[1]
  return count === undefined ? undefined : Number(count)
}

/** The user, in place, of the move that opens the event's action; with `named`, only when that
 * move's name passes it. */
export function moveUser(
  { action, state }: EffectScene,
  named: (move: string) => boolean = () => true,
): InPlace | undefined {
  const [first] = action
  if (first?.kind !== 'move') return undefined
  return named(first.move) ? state.inPlace(first.user) : undefined
}

/** Whether the move `name` is Perish Song. */
const isPerishSong = (name: string): boolean => PERISH_SONG.has(effectId('move', name) ?? '')

/** ServerControl_FaintPokemon of `who` by a handler (BTL_HANDLER_FAINT), with the clear where it
 * holds a trap of ours (traps.ts). */
const handlerFaint = (scene: EffectScene, fainting: Standing): ServerCommand[] => [
  ...faintPokemon(scene.numbers, fainting.monId),
  ...faintClear(scene, fainting),
]

/** Perish Song's condition on one hearer (ServerControl_SimpleCondition through
 * ServerControl_AddCondition): SC_OP_SET_CONDITION with the turns of the move's data, and no line
 * (GetConditionAddMessage has none for it). At a turn's end ConditionEndTurnPerishSong says the
 * count (PerishSongMessage), and at 0 ConditionCuredPerishSong says it and faints the Pokémon at
 * once through BTL_HANDLER_FAINT. */
function perishStart(scene: EffectScene, event: EventOf<'effectStart'>) {
  const count = perishCount(event.effect.name)
  const who = scene.state.inPlace(event.who)
  if (count === undefined || who === undefined || event.cause !== undefined) return undefined
  const said = message(scene, LINES.perishCount, [who.monId, count])
  if (isPerishEnd(event)) return [said, ...handlerFaint(scene, { ...who, ref: event.who })]
  if (event.silent !== true) return [said]
  if (moveUser(scene, isPerishSong) === undefined) return undefined
  const value = scene.numbers.effects.moveConditions.perishSong
  return [conditionOp(scene, who.monId, 'CONDITION_PERISH_SONG', value)]
}

/** HandlerSpiderWeb through BattleHandler_AddCondition: SC_OP_SET_CONDITION with the trapper's mon
 * ID (BtlCalc_MakePokeCondition) and no effect, then the handler's line. The trapping moves are
 * those the generator finds served that handler (traps.ts). */
function trapped(scene: EffectScene, event: EventOf<'effectStart'>) {
  const move = trapMove(scene, scene.at)
  const trapper = move && scene.state.inPlace(move.user)
  const who = scene.state.inPlace(event.who)
  if (who === undefined || !trapper) return undefined
  const { base, perMon } = scene.numbers.effects.moveConditions.trapper
  const value = base + perMon * trapper.monId
  return [
    conditionOp(scene, who.monId, 'CONDITION_MEAN_LOOK', value),
    message(scene, LINES.trapped, [who.monId]),
  ]
}

/** HandlerPerishSongStart at BTL_EVENT_MOVE_EXECUTE_EFFECTIVE: its line, after the conditions. */
function perishSong(scene: EffectScene, event: EventOf<'fieldActivate'>) {
  return causeId('move', event.effect) === 'perishsong'
    ? [message(scene, LINES.perishSong, [])]
    : undefined
}

/** HandlerDestinyBondReady: the line that its user tries to take its foe down. */
function destinyBondReady(scene: EffectScene, event: EventOf<'singleMove'>) {
  const who = scene.state.inPlace(event.who)
  if (who === undefined || effectId('move', event.effect.name) !== 'destinybond') return undefined
  return [message(scene, LINES.destinyBond, [who.monId])]
}

/** HandlerDestinyBondDamage: its user faints through ServerControl_FaintPokemon, then the line that
 * it took its attacker down; the attacker's faint follows at the log's faint (faints.ts). */
function destinyBondTaking(scene: EffectScene, event: EventOf<'effectActivate'>) {
  const who = event.who && scene.state.inPlace(event.who)
  if (who === undefined || !event.who || !isDestinyBondTaking(event)) return undefined
  return [
    ...handlerFaint(scene, { ...who, ref: event.who }),
    message(scene, LINES.destinyBondTook, [who.monId]),
  ]
}

/** Whether `who` used its move this turn before the event (the turn flag the server sets after a
 * fight action), and the last move it used before the event. */
function movesOf({ events, at }: EffectScene, who: EventOf<'effectStart'>['who']) {
  let acted = false
  let thisTurn = true
  for (const event of events.slice(0, at).reverse()) {
    if (event.kind === 'turn') thisTurn = false
    const actor = event.kind === 'move' ? event.user : event.kind === 'cant' ? event.who : undefined
    const own = actor !== undefined && sameRef(actor, who)
    if (own && thisTurn) acted = true
    if (own && event.kind === 'move') return { acted, last: event.move }
  }
  return { acted, last: undefined }
}

/** HandlerEncore through BattleHandler_AddCondition: SC_OP_SET_CONDITION with the move it holds
 * at the handler's turns, a turn more for a target that acted (AddTurnCondition), then its line.
 * HandlerTaunt the same with BtlCalc_MakeTurnCondition and GetConditionAddMessage's line. */
function encoreOrTaunt(scene: EffectScene, event: EventOf<'effectStart'>) {
  const id = effectId('move', event.effect.name)
  const who = scene.state.inPlace(event.who)
  const { acted, last } = movesOf(scene, event.who)
  const { encore, taunt } = scene.numbers.effects.moveConditions
  const turn = (base: number, step: number) => base + (acted ? step : 0)
  if (who === undefined || event.cause !== undefined) return undefined
  if (id === 'encore' && last !== undefined) {
    const value = turn(encore.base, encore.acted) + encore.perMove * gen5Move(last)
    return [
      conditionOp(scene, who.monId, 'CONDITION_ENCORE', value),
      message(scene, LINES.encored, [who.monId]),
    ]
  }
  if (id !== 'taunt' || event.effect.kind !== 'move') return undefined
  const value = turn(taunt.base, taunt.acted)
  return [
    conditionOp(scene, who.monId, 'CONDITION_TAUNT', value),
    message(scene, LINES.taunted, [who.monId]),
  ]
}

/** The ends of Encore and Taunt by @pkmn's Gen 5 move ID: Condition_SetCureMessage's line and the
 * condition. */
const COUNT_ENDS = new Map<string | undefined, { line: typeof LINES.encored; condition: Counted }>([
  ['encore', { line: LINES.encoreEnded, condition: 'CONDITION_ENCORE' }],
  ['taunt', { line: LINES.tauntWoreOff, condition: 'CONDITION_TAUNT' }],
])

/** The end of Encore or Taunt (ConditionCured): its line, after the cure where the turn's check does
 * not clear the count (turn-check.ts), as for an Encore whose move has no PP left. */
function encoreOrTauntEnd(scene: EffectScene, event: EventOf<'effectEnd'>) {
  const end = COUNT_ENDS.get(effectId('move', event.effect.name))
  const who = scene.state.inPlace(event.who)
  if (end === undefined || who === undefined || event.silent === true) return undefined
  return [...cureBeforeEnd(scene, who.monId, end.condition), message(scene, end.line, [who.monId])]
}

/** A move that Taunt stops (ServerDisplay_MoveFailMessage's case for the taunt): the line with the
 * Pokémon and the move. The other conditions that bar a move have no line of ours. */
function tauntBlock(scene: EffectScene, event: EventOf<'cant'>) {
  const who = scene.state.inPlace(event.who)
  const { reason, move } = event
  if (who === undefined || move === undefined || reason.kind !== 'move') return undefined
  if (effectId('move', reason.name) !== 'taunt') return undefined
  return [message(scene, LINES.tauntBlocked, [who.monId, gen5Move(move)])]
}

/** The conditions' sequences by the kind of event they write. */
export const CONDITION_SEQUENCES = {
  effectStart: (scene, event) =>
    perishStart(scene, event) ?? trapped(scene, event) ?? encoreOrTaunt(scene, event),
  effectEnd: encoreOrTauntEnd,
  fieldActivate: perishSong,
  singleMove: destinyBondReady,
  effectActivate: destinyBondTaking,
  cant: tauntBlock,
} as const satisfies Sequences

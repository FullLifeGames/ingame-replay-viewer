// The server's sequences of the conditions that Gen 2's test replays hold (#162): Perish Song as it
// is sung, its count at each turn's end and its count of 0, Mean Look's trap, and Destiny Bond as
// its user readies it and as it takes the attacker down. Each stands in the order pokebw2's
// src/battle/btl_server_flow.c, src/battle/handler/move_handlers.c and
// src/battle/handler/condition_effects.c put it into the queue; a count of 0 faints its Pokémon at
// the log's faint (faints.ts). Pure: every number of the game comes in from build/gen5/bw2.json.
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { battleConstant, type EffectScene, message, type Sequences } from './effect-scene.ts'
import { faintPokemon, isDestinyBondTaking } from './faints.ts'
import { causeId, conditionCauseId, effectId } from './names.ts'
import type { EventOf } from './rules.ts'

/** The moves whose handler is HandlerSpiderWeb, by @pkmn's Gen 5 move ID. */
const TRAPPING_MOVES: ReadonlySet<string> = new Set(['meanlook', 'block', 'spiderweb'])

/** Perish Song, by @pkmn's Gen 5 move ID. */
const PERISH_SONG: ReadonlySet<string> = new Set(['perishsong'])

/** The count of Perish Song an effect names (`perish3` to `perish0`), or undefined. */
function perishCount(name: string): number | undefined {
  const count = /^perish([0-3])$/.exec(name)?.[1]
  return count === undefined ? undefined : Number(count)
}

/** The user of the move that opens the event's action when that move is one of `moves`. */
function moveUser({ action }: EffectScene, moves: ReadonlySet<string>) {
  const [first] = action
  return first?.kind === 'move' && moves.has(effectId('move', first.move) ?? '')
    ? first.user
    : undefined
}

/** Perish Song's condition on one hearer (ServerControl_SimpleCondition through
 * ServerControl_AddCondition): SC_OP_SET_CONDITION with the turns of the move's data, and no line
 * (GetConditionAddMessage has none for it). At a turn's end ConditionEndTurnPerishSong says the
 * count (PerishSongMessage), and at 0 ConditionCuredPerishSong says it before the faint. */
function perishStart(scene: EffectScene, event: EventOf<'effectStart'>) {
  const count = perishCount(event.effect.name)
  const who = scene.state.inPlace(event.who)
  if (count === undefined || who === undefined || event.cause !== undefined) return undefined
  if (event.silent !== true) return [message(scene, LINES.perishCount, [who.monId, count])]
  if (moveUser(scene, PERISH_SONG) === undefined) return undefined
  const condition = battleConstant(scene, 'CONDITION_PERISH_SONG')
  const value = scene.numbers.effects.moveConditions.perishSong
  return [{ command: 'SC_OP_SET_CONDITION', args: [who.monId, condition, value] }]
}

/** HandlerSpiderWeb through BattleHandler_AddCondition: SC_OP_SET_CONDITION with the trapper's mon
 * ID (BtlCalc_MakePokeCondition) and no effect, then the handler's line. */
function trapped(scene: EffectScene, event: EventOf<'effectStart'>) {
  const user = moveUser(scene, TRAPPING_MOVES)
  const who = scene.state.inPlace(event.who)
  const trapper = user && scene.state.inPlace(user)
  if (conditionCauseId(event.effect) !== 'trapped' || who === undefined || !trapper) {
    return undefined
  }
  const { base, perMon } = scene.numbers.effects.moveConditions.trapper
  const value = base + perMon * trapper.monId
  return [
    {
      command: 'SC_OP_SET_CONDITION',
      args: [who.monId, battleConstant(scene, 'CONDITION_MEAN_LOOK'), value],
    },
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
  if (who === undefined || !isDestinyBondTaking(event)) return undefined
  return [
    ...faintPokemon(scene.numbers, who.monId),
    message(scene, LINES.destinyBondTook, [who.monId]),
  ]
}

/** The conditions' sequences by the kind of event they write. */
export const CONDITION_SEQUENCES = {
  effectStart: (scene, event) => perishStart(scene, event) ?? trapped(scene, event),
  fieldActivate: perishSong,
  singleMove: destinyBondReady,
  effectActivate: destinyBondTaking,
} as const satisfies Sequences

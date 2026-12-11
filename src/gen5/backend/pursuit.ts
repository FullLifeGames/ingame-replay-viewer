// Pursuit on a switch by choice (#141, #159). ServerControl_ChangePokemon puts the recall line of
// the Pokémon that leaves (ServerDisplay_RecallMessage) before ServerControl_SwitchOut runs the
// Pursuit's action through ActionOrder_InterruptProc, and the recall follows only if the Pokémon
// still stands. The log's activation stands before the Pursuit, so it writes the line, and the
// switch after it leaves the line out. A Pokémon that its own self-switch move takes out (U-turn)
// has its went-back line before the Pursuit instead, and no recall: the activation writes that
// line and the switch leaves it out (#195). Pure.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { sameRef } from './hits.ts'
import { effectId, gen5 } from './names.ts'
import type { EventOf } from './rules.ts'

/** ServerDisplay_RecallMessage: the line for the Pokémon `monId` that the side's client calls
 * back. */
export const recallLine = (client: number, monId: number): ServerCommand => ({
  command: 'SC_RECALL_MSG',
  args: [client, monId],
})

/** Whether `event` is Pursuit's activation on a Pokémon that leaves. */
export const isPursuit = (event: ScriptEvent): event is EventOf<'effectActivate'> =>
  event.kind === 'effectActivate' &&
  event.effect.kind === 'move' &&
  effectId('move', event.effect.name) === 'pursuit'

/** Pursuit's activations of the turn so far, before the event at `at`, each with the last move that
 * its Pokémon made this turn. */
function pursued(events: readonly ScriptEvent[], at: number) {
  const before = events.slice(0, at)
  const turn = before.slice(before.findLastIndex((event) => event.kind === 'turn') + 1)
  return turn.flatMap((event, i) => {
    if (!isPursuit(event) || event.who === undefined) return []
    const { who } = event
    const moved = turn
      .slice(0, i)
      .findLast((one): one is EventOf<'move'> => one.kind === 'move' && sameRef(who, one.user))
    return [{ who, moved }]
  })
}

/** The Pokémon whose recall line Pursuit's activations put in the turn so far, before the event at
 * `at`: those that had not moved, so their switch is a choice. */
export const recalledUnderPursuit = (events: readonly ScriptEvent[], at: number): PokemonRef[] =>
  pursued(events, at).flatMap(({ who, moved }) => (moved === undefined ? [who] : []))

/** The Pokémon that leave through their own self-switch move (U-turn, Volt Switch: @pkmn's
 * `selfSwitch === true`) and that Pursuit's activations caught in the turn so far, before the event
 * at `at`: the activation puts their went-back line. */
export const wentBackUnderPursuit = (events: readonly ScriptEvent[], at: number): PokemonRef[] =>
  pursued(events, at).flatMap(({ who, moved }) =>
    moved !== undefined && gen5.moves.get(moved.move)?.selfSwitch === true ? [who] : [],
  )

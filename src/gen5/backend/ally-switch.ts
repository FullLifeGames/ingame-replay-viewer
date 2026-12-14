// Ally Switch (#202): HandlerAllySwitch (src/battle/handler/move_handlers.c) pushes
// BTL_HANDLER_SWAP_POKE with the user and its ally, and BattleHandler_SwapPoke
// (src/battle/btl_server_flow.c) runs ServerControl_MoveCore, which swaps the two Pokémon in the
// server's places and in the party and puts SC_SWAP_POS with the client and the two positions, the
// user's first, and then puts the handler's line with the user and the ally. A fainted Pokémon of
// the two stops it with no command at all, where Showdown fails the move. The log names the swap by
// `|swap|` after the move's line; the places it names are the ones before the swap, and the party
// state swaps the two orders once the sequence is written (battle-state.ts). Pure: every number of
// the game comes in from build/gen5/bw2.json.
import { GEN5_DOUBLES_LINES } from './doubles-lines.ts'
import { type EffectScene, message, type Sequences } from './effect-scene.ts'
import { causeId } from './names.ts'
import type { EventOf } from './rules.ts'

/** SC_SWAP_POS and the line of the swap; undefined for a swap that no move of Gen 5 causes, which
 * stays unplayed by name. */
function allySwitch(scene: EffectScene, event: EventOf<'swap'>) {
  if (causeId('move', event.cause) !== 'allyswitch') return undefined
  const user = scene.state.placed(event.who, event.line)
  const ally = scene.state.placed(event.ally, event.line)
  const client = scene.state.clientOf(event.who.side)
  return [
    { command: 'SC_SWAP_POS', args: [client, user.pos, ally.pos] },
    message(scene, GEN5_DOUBLES_LINES.switchedPlaces, [user.monId, ally.monId]),
  ]
}

/** Ally Switch's swap of two allies. */
export const ALLY_SWITCH_SEQUENCES = { swap: allySwitch } as const satisfies Sequences

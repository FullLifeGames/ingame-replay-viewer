// Max Guard, found by @pkmn's data and not by its name: the one Max Move that is a stalling move,
// as Protect is (#135, plan D7). @pkmn/protocol turns Protect's `-activate` into `-block` and
// leaves Max Guard's `-activate|…|move: Max Guard`, so the script makes that a block too
// (`rules/effects.ts`), and the Gen 3 text says Protect's lines for it (`phrases-turn.ts`).
import { Dex } from '@pkmn/dex'

/** Whether the move `name` is a Max Move that guards its user for the turn, as Protect does. */
export function isMaxGuard(name: string): boolean {
  const move = Dex.moves.get(name)
  return move.exists && Boolean(move.isMax) && move.stallingMove === true
}

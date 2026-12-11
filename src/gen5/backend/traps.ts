// The hold that Mean Look, Block and Spider Web set (HandlerSpiderWeb, conditions.ts) hangs on its
// trapper. When the trapper leaves or faints, pokebw2's ServerControl_ClearMonDependentEffects
// (src/battle/btl_server_flow.c) cures what hangs on it: SC_OP_CURE_MON_DEPENDENT_CONDITIONS for
// each Pokémon that BtlFlowMonIter walks, those in place with HP left, then
// SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON. ServerControl_CheckFainted runs it after SC_FAINT, and
// ServerControl_SwitchOutCore before SC_OP_CLEAR_FOR_SWITCH, while the Pokémon that leaves still
// stands in its place. The writer sends the two ops where the Pokémon that leaves or faints holds
// a trap of ours on a Pokémon still in place (#195, lane plan D7): of the conditions that hang on
// another Pokémon, the writer sets that one alone. Pure: the trapping moves come in from
// build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { EffectNumbers } from '../bw2-flow-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState, Standing } from './battle-state.ts'
import { ACTION_OPENERS } from './blocks.ts'
import { sameRef } from './hits.ts'
import { conditionCauseId, constantMatches } from './names.ts'
import type { EventOf } from './rules.ts'
import { refKey } from './slots.ts'

/** What the rule reads: the Pokémon standing, the trapping moves, and the script's events with
 * the index of the event that faints or sends back the Pokémon among them. */
export interface TrapScene {
  readonly state: Pick<BattleState, 'standing'>
  readonly numbers: { readonly effects: Pick<EffectNumbers, 'trappingMoves'> }
  readonly events: readonly ScriptEvent[]
  readonly at: number
}

/** The kinds of event that open an action (blocks.ts) or stand alone in one, as a turn does. */
const isOpening = (kind: ScriptEvent['kind']) => ACTION_OPENERS.has(kind) || kind === 'turn'

/** The move that sets the trap at `at`: the event is a trap, and the move that opens its action is
 * one the generator finds served HandlerSpiderWeb (effects.trappingMoves). Else undefined. */
export function trapMove(
  { numbers, events }: Pick<TrapScene, 'numbers' | 'events'>,
  at: number,
): EventOf<'move'> | undefined {
  const event = events[at]
  if (event?.kind !== 'effectStart' || conditionCauseId(event.effect) !== 'trapped') {
    return undefined
  }
  const opener = events.slice(0, at).findLast((one) => isOpening(one.kind))
  if (opener?.kind !== 'move') return undefined
  const traps = numbers.effects.trappingMoves.some((one) => constantMatches(one, opener.move))
  return traps ? opener : undefined
}

/** The Pokémon that a trap of `holder`'s holds, by `refKey`: a trap set since `holder`'s last
 * send-in, on a Pokémon with no send-in or faint since. */
function heldBy(scene: TrapScene, holder: PokemonRef): Set<string> {
  const held = new Set<string>()
  for (const [at, event] of scene.events.slice(0, scene.at).entries()) {
    if (event.kind === 'switchIn' && sameRef(event.who, holder)) held.clear()
    if (event.kind === 'switchIn' || event.kind === 'faint') held.delete(refKey(event.who))
    const move = trapMove(scene, at)
    if (move !== undefined && event.kind === 'effectStart' && sameRef(move.user, holder)) {
      held.add(refKey(event.who))
    }
  }
  return held
}

/** ServerControl_ClearMonDependentEffects' ops for `leaving` with `standing` walked, where it
 * holds a trap of ours on one of them; none otherwise. */
function clearOps(scene: TrapScene, leaving: Standing, standing: Standing[]): ServerCommand[] {
  const held = heldBy(scene, leaving.ref)
  if (!standing.some(({ ref }) => !sameRef(ref, leaving.ref) && held.has(refKey(ref)))) return []
  return [
    ...standing.map(({ monId }) => ({
      command: 'SC_OP_CURE_MON_DEPENDENT_CONDITIONS',
      args: [monId, leaving.monId],
    })),
    { command: 'SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON', args: [leaving.monId] },
  ]
}

/** The clear of ServerControl_CheckFainted for `fainting`: the walk leaves it out, as its HP is 0
 * there, though the battle state follows the faint at the log's own line. */
export const faintClear = (scene: TrapScene, fainting: Standing): ServerCommand[] =>
  clearOps(
    scene,
    fainting,
    scene.state.standing().filter(({ monId }) => monId !== fainting.monId),
  )

/** The clear of ServerControl_SwitchOutCore for `out`: the walk takes it in its place, where the
 * battle state holds the incoming Pokémon already (the party swaps before the commands). */
export const switchOutClear = (scene: TrapScene, out: Standing): ServerCommand[] =>
  clearOps(
    scene,
    out,
    scene.state.standing().map((one) => (one.pos === out.pos ? out : one)),
  )

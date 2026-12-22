// The hold that Mean Look, Block and Spider Web set (HandlerSpiderWeb, conditions.ts) hangs on its
// trapper. When the trapper leaves or faints, pokebw2's ServerControl_ClearMonDependentEffects
// (src/battle/btl_server_flow.c) cures what hangs on it: SC_OP_CURE_MON_DEPENDENT_CONDITIONS for
// each Pokémon that BtlFlowMonIter walks, those in place with HP left, then
// SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON. ServerControl_CheckFainted runs it after SC_FAINT, and
// ServerControl_SwitchOutCore before SC_OP_CLEAR_FOR_SWITCH, while the Pokémon that leaves still
// stands in its place. A bind's value names its binder too (HandlerBind, residual.ts), and the same
// pair cures it (#202). The writer sends the two ops where the Pokémon that leaves or faints holds a
// trap or a bind of ours on a Pokémon still in place (#195, lane plan D7): of the conditions that
// hang on another Pokémon, the writer sets those two alone. A user of Imprison takes them too
// (#226): its field effect hangs on it (bars.ts). Pure: the trapping moves come in from
// build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { EffectNumbers } from '../bw2-flow-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState, Standing } from './battle-state.ts'
import { isSealing } from './bars.ts'
import { boundBy, freedOf } from './binding.ts'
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

/** The two holds of ours that hang on another Pokémon. */
const HOLDS = ['trap', 'binding'] as const
type Hold = (typeof HOLDS)[number]

/** The hold of `holder`'s that the event at `at` sets, if any. */
function holdSet(scene: TrapScene, at: number, holder: PokemonRef): Hold | undefined {
  const event = scene.events[at]
  const trap = trapMove(scene, at)
  if (trap !== undefined) return sameRef(trap.user, holder) ? 'trap' : undefined
  if (event?.kind !== 'effectStart' || event.source === undefined) return undefined
  return boundBy(event) && sameRef(event.source, holder) ? 'binding' : undefined
}

/** The holds on a Pokémon that `event` ends: both as it comes in or faints, a bind at its end. */
function holdsEnded(event: ScriptEvent): readonly Hold[] {
  if (event.kind === 'switchIn' || event.kind === 'faint') return HOLDS
  return freedOf(event) ? ['binding'] : []
}

/** Whether a trap or a bind of `holder`'s holds a Pokémon: one set since `holder`'s last send-in,
 * with no end on that Pokémon since. */
function heldBy(scene: TrapScene, holder: PokemonRef): (ref: PokemonRef) => boolean {
  const held = new Set<string>()
  const keyOf = (hold: Hold, ref: PokemonRef) => `${hold} ${refKey(ref)}`
  for (const [at, event] of scene.events.slice(0, scene.at).entries()) {
    if (!('who' in event)) continue
    const { who } = event
    if (event.kind === 'switchIn' && sameRef(who, holder)) held.clear()
    for (const hold of holdsEnded(event)) held.delete(keyOf(hold, who))
    const set = holdSet(scene, at, holder)
    if (set !== undefined) held.add(keyOf(set, who))
  }
  return (ref) => HOLDS.some((hold) => held.has(keyOf(hold, ref)))
}

/** ServerControl_ClearMonDependentEffects' ops for `leaving` with `standing` walked, where it
 * holds a trap or a bind of ours on one of them, or its Imprison stands (#226); none otherwise. */
function clearOps(scene: TrapScene, leaving: Standing, standing: Standing[]): ServerCommand[] {
  const isHeld = heldBy(scene, leaving.ref)
  const holds = standing.some(({ ref }) => !sameRef(ref, leaving.ref) && isHeld(ref))
  if (!holds && !isSealing(scene.events, scene.at, leaving.ref)) return []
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

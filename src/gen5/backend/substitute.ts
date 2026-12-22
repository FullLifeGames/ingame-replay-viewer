// The server's sequences of a Substitute (#109, lane plan D10): its start, a hit on it, and its
// end when a hit breaks it, each in the order pokebw2's src/battle/btl_server_flow.c puts it into
// the queue. The log puts the start before its HP drop, the game the drop first
// (ServerControl_Substitute): the start writes the whole sequence with the drop's HP, and the
// drop's line shows in the start's block (`substituteShows`, which the writer puts beside the
// block's lines). Pure: every number of the game comes in from build/gen5/bw2.json.
import type { Hit, ScriptEvent } from '../../script/events.ts'
import type { Effect, PokemonRef } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { GEN5_DEGREE, GEN5_EFFECTIVENESS } from './effect-names.ts'
import {
  battleConstant,
  type EffectScene,
  message,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import { hitLines } from './hits.ts'
import { constantMatches, effectId, gen5, gen5Move } from './names.ts'
import type { EventOf } from './rules.ts'
import { refKey } from './slots.ts'
import { typesAt } from './types-now.ts'

/** Whether an effect is the move Substitute's doll. */
export const isSubstitute = (effect: Effect) => effectId('move', effect.name) === 'substitute'

/** A move's hit on a doll as the log writes it: the doll stands, or it breaks. */
export type DollHit = EventOf<'effectActivate' | 'effectEnd'> & { readonly who: PokemonRef }

/** Whether `event` is a move's hit on a doll. */
export function isDollHit(event: ScriptEvent): event is DollHit {
  if (event.kind !== 'effectActivate' && event.kind !== 'effectEnd') return false
  const hits = event.kind === 'effectActivate' ? event.damage === true : event.silent !== true
  return hits && event.who !== undefined && isSubstitute(event.effect)
}

/** The HP drop of the Substitute's start at `at`: the next event, a damage of its holder with no
 * cause. */
function startDrop(events: readonly ScriptEvent[], at: number): EventOf<'damage'> | undefined {
  const start = events[at]
  const drop = events[at + 1]
  if (start?.kind !== 'effectStart' || start.silent === true || !isSubstitute(start.effect)) {
    return undefined
  }
  const own = drop?.kind === 'damage' && drop.cause === undefined
  return own && refKey(drop.who) === refKey(start.who) ? drop : undefined
}

/** The log lines a Substitute's start at `at` shows besides its own: its HP drop's. */
export function substituteShows(events: readonly ScriptEvent[], at: number): number[] {
  const drop = startDrop(events, at)
  return drop === undefined ? [] : [drop.line]
}

/** ServerControl_Substitute: the HP drop with its gauge (ServerDisplay_SimpleHP), the doll's HP
 * as the cost (SC_OP_CREATE_SUBSTITUTE), the doll at the position, and the line. */
function start(scene: EffectScene, event: EventOf<'effectStart'>): ServerCommand[] | undefined {
  const drop = startDrop(scene.events, scene.at)
  const who = scene.state.inPlace(event.who)
  if (drop === undefined || who === undefined) return undefined
  const cost = scene.state.hpOf(event.who) - scene.state.hpOn(event.who, drop.hp)
  if (cost <= 0) return undefined
  return [
    ...simpleHp(scene, event.who, drop.hp, who.monId),
    { command: 'SC_OP_CREATE_SUBSTITUTE', args: [who.monId, cost] },
    { command: 'SC_SUBSTITUTE_CREATE', args: [who.pos] },
    message(scene, LINES.substitute, [who.monId]),
  ]
}

/** The HP drop of a Substitute's start, which the start wrote already: no hit plays, and the bar
 * moves only where the game's HP still differs from the log's. */
function drop(scene: EffectScene, event: EventOf<'damage'>): ServerCommand[] | undefined {
  if (startDrop(scene.events, scene.at - 1) !== event) return undefined
  const who = scene.state.inPlace(event.who)
  const op = who && scene.state.hpTo(event.who, event.hp)
  return who && op ? [op, { command: 'SC_UPDATE_HP_GAUGE', args: [who.monId] }] : []
}

/** The move of the action that hits the holder `who`: its last move before the event, by another
 * Pokémon, on `who`. */
function hitBy(scene: EffectScene, who: PokemonRef): EventOf<'move'> | undefined {
  const move = scene.action.slice(0, scene.index).findLast((event) => event.kind === 'move')
  if (move?.kind !== 'move' || move.target === undefined) return undefined
  const onHolder = refKey(move.target) === refKey(who) && refKey(move.user) !== refKey(who)
  return onHolder ? move : undefined
}

/** The effectiveness the log names for a factor of the type chart; none for an immunity. */
function loggedAs(factor: number): Hit['effectiveness'] | 'plain' | undefined {
  if (factor === 0) return undefined
  if (factor === 1) return 'plain'
  return factor > 1 ? 'super' : 'resisted'
}

/** Whether the server sets the type of the move `name` in battle (effects.typedInBattle):
 * HandlerHiddenPowerType and the like rewrite BTL_EVAR_MOVE_TYPE, so @pkmn's type says nothing. */
const typedInBattle = (scene: EffectScene, name: string): boolean =>
  scene.numbers.effects.typedInBattle.some((constant) => constantMatches(constant, name))

/** The factor of @pkmn's Gen 5 type chart for `move` on the types the holder has at the hit
 * (types-now.ts), or undefined where the move's type is set in battle or a name is unknown. */
function chartFactor(scene: EffectScene, move: string, holder: PokemonRef): number | undefined {
  const entry = gen5.moves.get(move)
  const types = typesAt(scene, scene.at, holder)
  if (entry === undefined || types === undefined || typedInBattle(scene, entry.name)) {
    return undefined
  }
  return gen5.types.totalEffectiveness(entry.type, [...types])
}

/** The type effectiveness of a hit on the doll (plan D8): the chart's factor (GEN5_DEGREE) where
 * the log names its direction, else the log's degree (GEN5_EFFECTIVENESS). The log's degree
 * stands for a move whose type the server sets in battle, and where the chart's direction is
 * another (a type that an ability changed, such as Normalize's moves). */
function degreeOf(scene: EffectScene, hit: Hit, move: string, holder: PokemonRef): string {
  const logged = hit.effectiveness ?? 'plain'
  const factor = chartFactor(scene, move, holder)
  const charted = factor === undefined ? undefined : GEN5_DEGREE[factor]
  return charted !== undefined && factor !== undefined && loggedAs(factor) === logged
    ? charted
    : GEN5_EFFECTIVENESS[logged]
}

/** ServerControl_DamageSubstitute of the move `move`: SC_DAMAGE_EFFECT with the holder, the type
 * effectiveness and the move, the doll's line, then the effectiveness and critical hit's lines, in
 * the form that names no Pokémon however many the move hits; for a doll that breaks then
 * ServerControl_BreakSubstitute's faded line, SC_OP_DELETE_SUBSTITUTE and the doll gone from the
 * position. A spread move writes its dolls through it too (spread.ts, #225). */
export function dollCommands(scene: EffectScene, event: DollHit, move: string): ServerCommand[] {
  const { monId, pos } = scene.state.placed(event.who, event.line)
  const effectiveness = battleConstant(scene, degreeOf(scene, event, move, event.who))
  const hit = [
    { command: 'SC_DAMAGE_EFFECT', args: [monId, effectiveness, gen5Move(move)] },
    message(scene, LINES.substituteHit, [monId]),
    ...hitLines(scene.numbers.text, event),
  ]
  if (event.kind === 'effectActivate') return hit
  return [
    ...hit,
    message(scene, LINES.substituteFaded, [monId]),
    { command: 'SC_OP_DELETE_SUBSTITUTE', args: [monId] },
    { command: 'SC_SUBSTITUTE_DELETE', args: [pos] },
  ]
}

/** A hit on a doll by the move that aims at its holder alone. */
function struck(scene: EffectScene, event: ScriptEvent): ServerCommand[] | undefined {
  if (!isDollHit(event) || scene.state.inPlace(event.who) === undefined) return undefined
  const move = hitBy(scene, event.who)
  return move && dollCommands(scene, event, move.move)
}

/** The Substitute's sequences by the kind of event they write: the start; its HP drop, no hit, as
 * above; and a hit that leaves the doll standing (`[damage]`) or breaks it. */
export const SUBSTITUTE_SEQUENCES = {
  effectStart: start,
  damage: drop,
  effectActivate: struck,
  effectEnd: struck,
} as const satisfies Sequences

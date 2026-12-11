// A Pokémon's types where an event of the log stands (#159): its species' types, or those the
// battle gave it since it came in (BattleHandler_ChangeType, which HandlerSoak, HandlerReflectType
// and the like run), less Flying in the turn of its Roost (splitTypeCore over the condition that
// HandlerRoost adds). A pure Flying type that roosts ends with no type here where the game says
// Normal: the type chart then gives no factor past the log's own degree. A Transform copies its
// target's types at that event (#195); a forme's types that no name of the log shows are not read.
// Pure.
import type { TypeName } from '@pkmn/data'

import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import { sameRef } from './hits.ts'
import { effectId, gen5 } from './names.ts'

/** What the types are read from: the script's events and each Pokémon's written species. */
interface TypeSource {
  readonly events: readonly ScriptEvent[]
  readonly state: { speciesOf(ref: PokemonRef): string }
}

/** Whether `who` roosts at `event` and the next one heals it. The script drops Roost's own
 * `|-singleturn|` line, and HandlerRoost acts where the move has an effect. */
const roosts = (event: ScriptEvent, next: ScriptEvent | undefined, who: PokemonRef): boolean =>
  event.kind === 'move' &&
  effectId('move', event.move) === 'roost' &&
  sameRef(event.user, who) &&
  next?.kind === 'heal' &&
  sameRef(next.who, who)

const isTypeChange = (event: ScriptEvent, who: PokemonRef) =>
  event.kind === 'effectStart' && sameRef(event.who, who) && event.effect.name === 'typechange'

/** Whether the event gives `who` types of its own: a type change, a Transform or a send-in. */
const setsTypes = (event: ScriptEvent, who: PokemonRef): boolean =>
  isTypeChange(event, who) ||
  ((event.kind === 'switchIn' || event.kind === 'transform') && sameRef(event.who, who))

/** The types `who` took last since it came in, its species' types where the battle changed none.
 * The change names its type, or the Pokémon whose types it copies (Reflect Type's `[of]`, and a
 * Transform's target, whose types it has at that event). */
function heldTypes(source: TypeSource, at: number, who: PokemonRef) {
  const { events } = source
  const last = events.slice(0, at).findLastIndex((event) => setsTypes(event, who))
  const change = events[last]
  if (change?.kind === 'transform') return typesAt(source, last, change.into)
  if (change?.kind !== 'effectStart') return gen5.species.get(source.state.speciesOf(who))?.types
  if (change.detail !== undefined) return typesNamed(change.detail)
  return change.source && typesAt(source, last, change.source)
}

/** The type the log names, or undefined where Gen 5 has none of that name. */
function typesNamed(name: string): readonly TypeName[] | undefined {
  const type = gen5.types.get(name)
  return type && [type.name]
}

/** The types of `who` at the event `at`, or undefined where the log names none that Gen 5 has. */
export function typesAt(
  source: TypeSource,
  at: number,
  who: PokemonRef,
): readonly TypeName[] | undefined {
  const before = source.events.slice(0, at)
  const turn = before.slice(before.findLastIndex((event) => event.kind === 'turn') + 1)
  const types = heldTypes(source, at, who)
  return turn.some((event, i) => roosts(event, turn[i + 1], who))
    ? types?.filter((type) => type !== 'Flying')
    : types
}

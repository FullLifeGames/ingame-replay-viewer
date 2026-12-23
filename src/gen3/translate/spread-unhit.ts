// The targets a spread move does not hit, in the order of the game's steps (#203). The pinned
// expansion says them one step at a time over all targets (src/battle_move_resolution.c:
// `CancelerTargetFailure`, then `CancelerAccuracyCheck`): Psychic Terrain, the Protect family, an
// absorbing ability, no effect (type, Levitate, Wonder Guard, Telepathy), then the misses. In each
// step the order is the user's ally, the left foe, the right foe (`GetTargetBySlot`). Showdown's
// Gen 3 to 6 simulators check immunity and accuracy before Protect, so the log's order differs.
import { toID } from '@pkmn/dex'

import type { ScriptEvent } from '../../script/events'
import type { PlacedRef } from '../../script/types'
import { POSITION } from '../stream/format'
import { namedPosition } from './active'
import { type EventOf, sameMon } from './context'

/** The abilities the game's step "no effect" tells, as @pkmn's ids; a spec reads them from the tree. */
export const NO_EFFECT_ABILITIES: ReadonlySet<string> = new Set([
  'levitate',
  'wonderguard',
  'telepathy',
])

/** The steps, in the order the game takes them. */
const STEP = { terrain: 1, protect: 2, ability: 3, noEffect: 4, miss: 5 } as const

/** The cases of `CancelerTargetFailure` that the steps stand for, in the order of the steps; a spec reads them. */
export const TARGET_FAILURE_CASES = [
  'PSYCHIC_TERRAIN',
  'PROTECT',
  'TARGET_BLOCKED',
  'EFFECTIVENESS',
] as const

const isAbility = (cause: { readonly kind?: string } | undefined) => cause?.kind === 'ability'

/** Whether `event` is an absorbing ability's heal, which tells its target not hit by itself. */
export const absorbs = (event: ScriptEvent): event is EventOf<'heal'> =>
  event.kind === 'heal' && isAbility(event.cause)

function stepOfImmune({ cause, prankster }: EventOf<'immune'>): number {
  // `CanTargetBlockPranksterMove` belongs to the ability's step (`TARGET_BLOCKED`).
  if (prankster) return STEP.ability
  if (!isAbility(cause)) return STEP.noEffect
  return NO_EFFECT_ABILITIES.has(toID(cause?.name)) ? STEP.noEffect : STEP.ability
}

function stepOfBlock({ effect }: EventOf<'block'>): number {
  if (effect.kind === 'ability') return STEP.ability
  return toID(effect.name) === 'psychicterrain' ? STEP.terrain : STEP.protect
}

/** The step that tells the event's target not hit, or undefined for an event that is no head. */
function stepOf(event: ScriptEvent): number | undefined {
  if (event.kind === 'miss') return STEP.miss
  if (event.kind === 'immune') return stepOfImmune(event)
  if (event.kind === 'block') return stepOfBlock(event)
  return absorbs(event) ? STEP.ability : undefined
}

/** The Pokémon the head is about; a miss names its target, if the log did. */
const targetOf = (event: ScriptEvent): PlacedRef | undefined => {
  if (event.kind === 'miss') return event.target
  return 'who' in event ? event.who : undefined
}

/** Whether the event at `at` is the heal or boost of an ability, right behind a head of its Pokémon. */
export function followsHead(events: readonly ScriptEvent[], at: number): boolean {
  const event = events[at]
  const previous = events[at - 1]
  if (event === undefined || previous === undefined) return false
  if (!(event.kind === 'heal' || event.kind === 'statChange') || !isAbility(event.cause))
    return false
  const who = targetOf(previous)
  if (who === undefined || !sameMon(who, event.who)) return false
  return stepOf(previous) !== undefined || followsHead(events, at - 1)
}

const place = (ref: PlacedRef) => POSITION[namedPosition(ref)]

/** The sort key of a head: its step, the ally first, then the foes by their battler. */
function keyOf(event: ScriptEvent, user: PlacedRef): [number, number, number] | undefined {
  const step = stepOf(event)
  const target = targetOf(event)
  if (step === undefined || target === undefined) return undefined
  return [step, target.side === user.side ? 0 : 1, place(target)]
}

const compare = (a: readonly number[], b: readonly number[]) =>
  a.reduce((result, value, at) => result || value - (b[at] ?? 0), 0)

/** One head and the events right behind it. */
interface Group {
  readonly key: readonly number[]
  readonly events: ScriptEvent[]
}

/**
 * `before`, with the groups that tell a target not hit first, in the game's steps, then the rest in
 * the log's order. A head the log gives no target stays among the rest.
 */
export function orderUnhit(before: readonly ScriptEvent[], user: PlacedRef): ScriptEvent[] {
  const groups: Group[] = []
  const rest: ScriptEvent[] = []
  for (const [at, event] of before.entries()) {
    const key = keyOf(event, user)
    const last = groups.at(-1)
    if (key !== undefined) groups.push({ key, events: [event] })
    else if (last !== undefined && followsHead(before, at) && before[at - 1] === last.events.at(-1))
      last.events.push(event)
    else rest.push(event)
  }
  groups.sort((a, b) => compare(a.key, b.key))
  return [...groups.flatMap(({ events }) => events), ...rest]
}

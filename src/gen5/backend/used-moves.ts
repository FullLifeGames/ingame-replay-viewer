// The last move that a Pokémon selected since it came in (#226): the move that Encore holds, the
// one that Torment bars, and the one that the client learns by SC_OP_UPDATE_USED_MOVE. A move that
// another effect called is not selected, so after Sleep Talk the last one is Sleep Talk itself, as
// GetPreviousMoveUsed gives it in pokebw2's src/battle/btl_pokeparam.c. ServerControl_Fight puts
// the command at the end of every move. The menu reads it under Torment alone (IsUnselectableMove,
// btl_client.c), and so does everything else of the client that we use, so the writer sends it for
// a Pokémon in torment alone (lane plan D1): with Torment's start, and at the end of each move of
// its own while Torment stands. The client forgets the move by itself as the Pokémon leaves or
// faints. Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { BattleNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState } from './battle-state.ts'
import type { Action } from './blocks.ts'
import { sameRef } from './hits.ts'
import { conditionCauseId, effectId, gen5Move, isCalledMove } from './names.ts'
import type { EventOf } from './rules.ts'

/** A Pokémon's stay in place: the events since it came in, and the Pokémon the log names it by
 * there: itself, and before the end of a disguise the one it posed as. */
export interface Stay {
  readonly events: readonly ScriptEvent[]
  readonly names: readonly PokemonRef[]
}

/** The stay of `who` before the event at `at`. */
export function stayOf(events: readonly ScriptEvent[], at: number, who: PokemonRef): Stay {
  const names = [who]
  let name = who
  for (let from = Math.min(at, events.length) - 1; from >= 0; from -= 1) {
    const event = events[from]
    if (event?.kind === 'switchIn' && sameRef(event.who, name)) {
      return { events: events.slice(from, at), names }
    }
    if (event?.kind !== 'replace' || !sameRef(event.who, name)) continue
    name = event.replaces
    names.push(name)
  }
  return { events: events.slice(0, at), names }
}

/** Whether `ref` is the Pokémon of `stay`. */
export const isOf = ({ names }: Pick<Stay, 'names'>, ref: PokemonRef): boolean =>
  names.some((name) => sameRef(name, ref))

/** Whether `event` is a move that the Pokémon of `stay` selected itself. */
const isSelected = (stay: Stay, event: ScriptEvent): event is EventOf<'move'> =>
  event.kind === 'move' && isOf(stay, event.user) && !isCalledMove(event)

/** Whether `event` is the line of a turn that a Pokémon of `stay` spends on its Bide, waiting or
 * releasing it, which has no move line. The silent end that drops a Bide is none. */
function isBideTurn(stay: Stay, event: ScriptEvent): boolean {
  if (event.kind !== 'effectActivate' && event.kind !== 'effectEnd') return false
  if (event.kind === 'effectEnd' && event.silent === true) return false
  if (event.who === undefined || !isOf(stay, event.who)) return false
  return effectId('move', event.effect.name) === 'bide'
}

/** Whether `event` took the action of the turn from the Pokémon of `stay`: a move it selected, one
 * it could not use, a turn of its Bide, or its hit on itself in confusion. */
function isAction(stay: Stay, event: ScriptEvent): boolean {
  if (isSelected(stay, event) || isBideTurn(stay, event)) return true
  const hurt = event.kind === 'damage' && conditionCauseId(event.cause) === 'confusion'
  return (hurt || event.kind === 'cant') && isOf(stay, event.who)
}

/** The last move that `who` selected before the event at `at`, and whether it used its action this
 * turn (the turn flag the server sets after a fight action). */
export function selectedBy(
  { events, at }: { readonly events: readonly ScriptEvent[]; readonly at: number },
  who: PokemonRef,
): { acted: boolean; last: EventOf<'move'> | undefined } {
  const stay = stayOf(events, at, who)
  const turn = stay.events.findLastIndex(({ kind }) => kind === 'turn')
  const acted = stay.events.slice(turn + 1).some((one) => isAction(stay, one))
  return { acted, last: stay.events.findLast((one) => isSelected(stay, one)) }
}

/** The moves that `who` selected since it came in, before the event at `at`, in their order. */
export function selectedSince(
  { events, at }: { readonly events: readonly ScriptEvent[]; readonly at: number },
  who: PokemonRef,
): EventOf<'move'>[] {
  const stay = stayOf(events, at, who)
  return stay.events.filter((one): one is EventOf<'move'> => isSelected(stay, one))
}

/** The moves that `who` selected since it turned into another Pokémon, before the event at `at`;
 * undefined where it did not since it came in. */
export function copiedSince(
  { events, at }: { readonly events: readonly ScriptEvent[]; readonly at: number },
  who: PokemonRef,
): EventOf<'move'>[] | undefined {
  const stay = stayOf(events, at, who)
  const turned = stay.events.findLastIndex((one) => one.kind === 'transform' && isOf(stay, one.who))
  if (turned === -1) return undefined
  return stay.events
    .slice(turned + 1)
    .filter((one): one is EventOf<'move'> => isSelected(stay, one))
}

/** The start of the effect of the move `id` that stands on `who` as the event at `at` comes;
 * undefined where none stands. */
function standing(
  id: string,
  { events, at }: { readonly events: readonly ScriptEvent[]; readonly at: number },
  who: PokemonRef,
): EventOf<'effectStart'> | undefined {
  const stay = stayOf(events, at, who)
  const last = stay.events.findLast(
    (one): one is EventOf<'effectStart'> | EventOf<'effectEnd'> =>
      (one.kind === 'effectStart' || one.kind === 'effectEnd') &&
      isOf(stay, one.who) &&
      effectId('move', one.effect.name) === id,
  )
  return last?.kind === 'effectStart' ? last : undefined
}

/** Whether the effect of the move `id` stands on `who` as the event at `at` comes. */
export const stands = (
  id: string,
  at: { readonly events: readonly ScriptEvent[]; readonly at: number },
  who: PokemonRef,
): boolean => standing(id, at, who) !== undefined

/** Whether Torment or Disable bars the move numbered `move` of `who` as the event at `at` comes:
 * Disable the move that its start names, Torment the last one that `who` used, Struggle too. */
export function barsMove(
  move: number,
  at: { readonly events: readonly ScriptEvent[]; readonly at: number },
  who: PokemonRef,
): boolean {
  const used = selectedSince(at, who).at(-1)?.move
  if (used !== undefined && gen5Move(used) === move && stands('torment', at, who)) return true
  const disabled = standing('disable', at, who)?.detail
  return disabled !== undefined && gen5Move(disabled) === move
}

/** What the command takes: the places, and the position of no target. */
interface UsedScene {
  readonly state: Pick<BattleState, 'inPlace' | 'targetOf'>
  readonly numbers: { readonly battle: Pick<BattleNumbers, 'posNone'> }
}

/** SC_OP_UPDATE_USED_MOVE for the Pokémon `monId` and the `move` it selected, with the position of
 * the target the log names. The result and the type stay 0: the client reads neither, and
 * bw2.json holds no numbers of the types. */
export function usedMove(
  { state, numbers }: UsedScene,
  monId: number,
  { move, target }: EventOf<'move'>,
): ServerCommand {
  const aimed = target && state.inPlace(state.targetOf(target))
  const number = gen5Move(move)
  const args = [monId, aimed?.pos ?? numbers.battle.posNone, 0, 0, number, number]
  return { command: 'SC_OP_UPDATE_USED_MOVE', args }
}

/** ServerControl_Fight's SC_OP_UPDATE_USED_MOVE at the end of `action`, whose move opens it: for a
 * move that a Pokémon in torment selected and that still stands in place. */
export function usedUnderTorment(
  scene: UsedScene & { readonly script: { readonly events: readonly ScriptEvent[] } },
  [first]: Action,
): ServerCommand[] {
  if (first?.kind !== 'move' || isCalledMove(first)) return []
  const { events } = scene.script
  const user = scene.state.inPlace(first.user)
  const before = { events, at: events.indexOf(first) }
  if (user === undefined || !stands('torment', before, first.user)) return []
  return [usedMove(scene, user.monId, first)]
}

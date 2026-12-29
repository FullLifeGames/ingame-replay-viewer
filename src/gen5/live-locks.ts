// The Choice lock in Black 2's own menu of live play (#241), the moves without PP and the moves
// that a transformed Pokémon used (#262). The game has a refusal of its own for the lock:
// IsUnselectableMove (pokebw2's src/battle/btl_client.c) reads the condition on the client's copy
// of the Pokémon before every other bar. The server of the battle sets it, and no block of the log
// does, so the page sends it before a turn's menu, from Showdown's request. The rule: the Pokémon
// in place holds a Choice item, the request leaves one listed move open and disables another, and
// the Pokémon selected that open move since it came in. Without the last part a holder that has not
// moved yet would hear the lock's words under a Taunt. Where other bars explain every disabled move
// (menu-bars.ts), the lock must be proven by a move selected while the item worked (#272). The move
// need not be the last one: under Klutz, Embargo and Magic Room the item does nothing and Showdown
// offers every move, so a lock set before goes, and it returns on the first move once the item
// works again. A list of Struggle alone names no move: there a holder of a Choice item is locked
// into the last one it selected while the item worked, and every other Pokémon has no lock. Under
// it the menu shows without PP what the Pokémon may be down to and nothing bars (`dryMoves`). Any
// other list of one move tells nothing, as a move the game locks by itself, so a lock set before
// stays. The client drops the condition by itself as the Pokémon leaves or faints, and the page
// forgets it then. Pure: no Node, no DOM; every number comes from build/gen5/bw2.json.
import type { Protocol } from '@pkmn/protocol'

import type { BattleScript, ScriptEvent } from '../script/events.ts'
import { battleConstant, conditionOp } from './backend/effect-scene.ts'
import { gen5, gen5Move, isLockedTurn } from './backend/names.ts'
import { clientBars, itemRests, workedMoves } from './backend/menu-bars.ts'
import type { ReplayNumbers } from './backend/replay.ts'
import { copiedSince, selectedSince } from './backend/used-moves.ts'
import { isStruggle } from './live-moves.ts'
import { moveNum } from './live-round.ts'
import { isGone, type ServerCommand } from './server-cmd.ts'

/** A Pokémon of the player's in place: its mon ID, the moves it selected since it came in, in their
 * order, the ones among them that it selected while its item worked, and what the client bars a
 * move by, the lock aside (menu-bars.ts). */
export interface LockFront {
  readonly monId: number
  readonly selected: readonly number[]
  readonly worked: readonly number[]
  readonly bars: (move: number) => boolean
}

/** The locks that the page set in the client. */
export interface ChoiceLocks {
  /** Follows the commands of the blocks a round plays: a Pokémon that leaves or faints loses its
   * lock. */
  sent(commands: readonly ServerCommand[]): void
  /** The commands that set and cure the locks of `fronts`, the left one first, before the menu
   * that `request` opens. */
  before(
    numbers: Pick<ReplayNumbers, 'battle' | 'effects'>,
    request: Protocol.Request | undefined,
    fronts: readonly LockFront[],
  ): ServerCommand[]
}

/** The numbers of `moves`. Struggle is none of a Pokémon's moves. */
function numbersOf(moves: readonly { readonly move: string }[]): number[] {
  const struggle = gen5Move('Struggle')
  return moves.map(({ move }) => gen5Move(move)).filter((move) => move !== struggle)
}

/** The numbers of the moves that the player's Pokémon `index` selected since it came in. */
export const selectedMoves = (events: readonly ScriptEvent[], index: number): number[] =>
  numbersOf(selectedSince({ events, at: events.length }, { side: 'near', index }))

/** The numbers of the copied moves that the player's Pokémon `index` paid PP for since it turned
 * into another one, once for each use; undefined where it holds its own moves. The turns that a
 * lock plays by itself take none. */
export function copiedMoves(events: readonly ScriptEvent[], index: number): number[] | undefined {
  const moves = copiedSince({ events, at: events.length }, { side: 'near', index })
  return moves && numbersOf(moves.filter((move) => !isLockedTurn(move)))
}

/** The numbers of the moves that can have locked the player's Pokémon `index` (`workedMoves`). */
export const lockingMoves = (events: readonly ScriptEvent[], index: number): number[] =>
  numbersOf(workedMoves(events, { side: 'near', index }))

/** The item and the moves of the Pokémon at a place, as the request gives them. */
export interface Holder {
  readonly item: string
  readonly moves: readonly string[]
}

const holdsChoice = ({ item }: Pick<Holder, 'item'>): boolean =>
  gen5.items.get(item)?.isChoice === true

/** The moves that the player's Pokémon `index` may be down to: the one it is locked into, else
 * every move it copied, else the last one it selected. */
function candidates(events: readonly ScriptEvent[], index: number, holder: Holder): number[] {
  const all = holder.moves.map((id) => moveNum(id) ?? NaN)
  const rests = itemRests({ events, at: events.length }, { side: 'near', index })
  const locked = holdsChoice(holder) && !rests ? lockingMoves(events, index).at(-1) : undefined
  if (locked !== undefined && all.includes(locked)) return [locked]
  if (copiedMoves(events, index) !== undefined) return all
  const last = selectedMoves(events, index).at(-1)
  return last === undefined ? [] : [last]
}

/** The moves of the player's Pokémon `index` that have no PP where the request lists Struggle
 * alone: those it may be down to that nothing in the client bars. */
export function dryMoves(
  script: Pick<BattleScript, 'teams' | 'events'>,
  index: number,
  holder: Holder,
): number[] {
  const bars = clientBars(script, { side: 'near', index })
  return candidates(script.events, index, holder).filter((move) => !bars(move))
}

/** The number of the one move that `listed` leaves open, or undefined for another count. */
function onlyOpen(listed: Protocol.MoveRequest['active'][number] & object): number | undefined {
  const [only, another] = listed.moves.filter((move) => !('disabled' in move && move.disabled))
  return only === undefined || another !== undefined ? undefined : moveNum(only.id)
}

/** The one open move of `listed` where the Pokémon selected it: since it came in, or, where other
 * bars explain every disabled move, while its item worked. A move without PP is disabled too and
 * says nothing about a lock. */
function openAmong(
  listed: Protocol.MoveRequest['active'][number] & object,
  { selected, worked, bars }: LockFront,
): number | undefined {
  const move = onlyOpen(listed)
  const proven = listed.moves.some(
    (one) => 'disabled' in one && one.disabled && one.pp !== 0 && !bars(moveNum(one.id) ?? NaN),
  )
  return move !== undefined && (proven ? selected : worked).includes(move) ? move : undefined
}

/** The move that the request locks the Pokémon at `place` into, by the rule: undefined for none,
 * and 'kept' where the request does not tell. */
function lockedMove(
  request: Protocol.MoveRequest,
  place: number,
  front: LockFront,
): number | 'kept' | undefined {
  const active = request.active[place]
  const member = request.side.pokemon[place]
  if (!active || member === undefined || member.fainted) return 'kept'
  const isChoice = holdsChoice(member)
  if (isStruggle(active.moves)) return isChoice ? (front.worked.at(-1) ?? 'kept') : undefined
  if (active.moves.length < 2) return 'kept'
  return isChoice ? openAmong(active, front) : undefined
}

export function choiceLocks(): ChoiceLocks {
  /** The locked move of each Pokémon with a lock, by mon ID. */
  const locks = new Map<number, number>()
  return {
    sent(commands) {
      for (const command of commands.filter(isGone)) locks.delete(command.args[0] ?? NaN)
    },
    before(numbers, request, fronts) {
      if (request?.requestType !== 'move') return []
      const { base, perMove } = numbers.effects.moveConditions.choiceLock
      const lock = 'CONDITION_CHOICE_LOCK'
      return fronts.flatMap((front, place): ServerCommand[] => {
        const { monId } = front
        const move = lockedMove(request, place, front)
        if (move === 'kept' || move === locks.get(monId)) return []
        if (move === undefined) {
          locks.delete(monId)
          const args = [monId, battleConstant({ numbers }, lock)]
          return [{ command: 'SC_OP_CURE_MOVE_CONDITION', args }]
        }
        locks.set(monId, move)
        return [conditionOp({ numbers }, monId, lock, base + perMove * move)]
      })
    },
  }
}

// The Choice lock in Black 2's own menu of live play (#241). The game has a refusal of its own for
// it: IsUnselectableMove (pokebw2's src/battle/btl_client.c) reads the condition on the client's
// copy of the Pokémon before every other bar. The server of the battle sets it, and no block of the
// log does, so the page sends it before a turn's menu, from Showdown's request. The rule: the
// Pokémon in place holds a Choice item, the request leaves one listed move open and disables
// another, and that open move is the last one the Pokémon selected since it came in. Without the
// last part a holder that has not moved yet would hear the lock's words under a Taunt. Under
// Klutz, Embargo and Magic Room the item does nothing and Showdown offers every move, so the rule
// does not hold and a lock set before goes; the game would ignore it too. A list of one move tells
// nothing, as Struggle where every move is barred or a move the game locks by itself, so a lock set
// before stays. The client drops the condition by itself as the Pokémon leaves or faints, and the
// page forgets it then. Pure: no Node, no DOM; every number comes from build/gen5/bw2.json.
import type { Protocol } from '@pkmn/protocol'

import type { ScriptEvent } from '../script/events.ts'
import { battleConstant, conditionOp } from './backend/effect-scene.ts'
import { gen5, gen5Move } from './backend/names.ts'
import type { ReplayNumbers } from './backend/replay.ts'
import { selectedBy } from './backend/used-moves.ts'
import { moveNum } from './live-round.ts'
import type { ServerCommand } from './server-cmd.ts'

/** A Pokémon of the player's in place: its mon ID, and the last move it selected since it came
 * in. */
export interface LockFront {
  readonly monId: number
  readonly last: number | undefined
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

/** The number of the last move that the player's Pokémon `index` selected since it came in. */
export function lastSelected(events: readonly ScriptEvent[], index: number): number | undefined {
  const { last } = selectedBy({ events, at: events.length }, { side: 'near', index })
  return last && gen5Move(last.move)
}

/** The number of the one move that `listed` leaves open, or undefined for another count. */
function onlyOpen(listed: Protocol.MoveRequest['active'][number] & object): number | undefined {
  const [only, another] = listed.moves.filter((move) => !('disabled' in move && move.disabled))
  return only === undefined || another !== undefined ? undefined : moveNum(only.id)
}

/** The move that the request locks the Pokémon at `place` into, by the rule: undefined for none,
 * and 'kept' where the request does not tell. */
function lockedMove(
  request: Protocol.MoveRequest,
  place: number,
  { last }: LockFront,
): number | 'kept' | undefined {
  const active = request.active[place]
  const member = request.side.pokemon[place]
  if (!active || member === undefined || member.fainted || active.moves.length < 2) return 'kept'
  const move = onlyOpen(active)
  return gen5.items.get(member.item)?.isChoice && move === last ? move : undefined
}

export function choiceLocks(): ChoiceLocks {
  /** The locked move of each Pokémon with a lock, by mon ID. */
  const locks = new Map<number, number>()
  return {
    sent(commands) {
      for (const { command, args } of commands) {
        const [monId = NaN] = args
        if (command === 'SC_FAINT' || command === 'SC_OP_CLEAR_FOR_SWITCH') locks.delete(monId)
      }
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

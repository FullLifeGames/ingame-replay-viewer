// The server's sequence of a move that hits one target more than once (#162), in the order
// pokebw2's ServerControl_DamageMultiHit (src/battle/btl_server_flow.c) puts it into the queue: the
// move's reserved animation stays empty (moves.ts), each hit puts its own SC_MOVE_ANIM and then
// the damage list of ServerControl_DamageListCore (the HP drop, the hit's sound, a critical hit's
// line, and SC_FAINT with no line where the hit knocks the target out); after the loop the
// effectiveness line once and the hit count's line; the target's fainted line follows at the log's
// faint (faints.ts). A multi-hit with another event between its hits waits whole (moves.ts). Pure:
// every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import { PLAIN_TURN } from '../moment.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { Action } from './blocks.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { type EffectScene, message, type Sequences } from './effect-scene.ts'
import { sameRef } from './hits.ts'
import { GEN5_LINES } from './lines.ts'
import { gen5Move, isHeldCall } from './names.ts'
import type { EventOf } from './rules.ts'

/** A multi-hit that plays: its move, its hits in order, and its hit count. */
interface MultiHit {
  readonly move: EventOf<'move'>
  readonly hits: readonly EventOf<'damage'>[]
  readonly count: EventOf<'hitCount'>
}

/** Whether `event` is a hit of the move on the Pokémon the hit count names: a hit with no cause. */
const isHitOn = (event: ScriptEvent | undefined, count: EventOf<'hitCount'>) =>
  event?.kind === 'damage' && event.cause === undefined && sameRef(event.who, count.who)

/**
 * The multi-hit whose hit count stands at `at` in `events`, when only its hits stand between its
 * move and the count and the move waits as no called move (names.ts' `isHeldCall`: its user's own
 * or Sleep Talk's call); undefined otherwise.
 */
export function multiHitAt(events: readonly ScriptEvent[], at: number): MultiHit | undefined {
  const count = events[at]
  if (count?.kind !== 'hitCount') return undefined
  let start = at - 1
  while (isHitOn(events[start], count)) start -= 1
  const move = events[start]
  if (move?.kind !== 'move' || isHeldCall(move) || start === at - 1) return undefined
  const hits = events.slice(start + 1, at).filter((event) => event.kind === 'damage')
  return { move, hits, count }
}

/** The multi-hit that opens `action` and plays, or undefined. */
export function multiHitOf(action: Action): MultiHit | undefined {
  const multi = multiHitAt(
    action,
    action.findIndex((event) => event.kind === 'hitCount'),
  )
  return multi?.move === action[0] ? multi : undefined
}

/** One hit: SC_MOVE_ANIM with the plain look, then ServerDisplay_Damage's HP drop and
 * SC_DAMAGE_PLURAL with the hit's sound and the target's mon ID as a byte, the critical hit's line
 * (ServerDisplay_CriticalHitMessage), and ServerControl_CheckFainted's SC_FAINT with no line, as
 * the target is the multi-hit's (`multiHitTargetId`). */
function hit(scene: EffectScene, event: EventOf<'damage'>, multi: MultiHit): ServerCommand[] {
  const user = scene.state.placed(multi.move.user, event.line)
  const target = scene.state.placed(event.who, event.line)
  const move = gen5Move(multi.move.move)
  const op = scene.state.hpTo(event.who, event.hp)
  const kind = scene.numbers.flow.damageKinds[event.effectiveness ?? 'plain']
  return [
    { command: 'SC_MOVE_ANIM', args: [user.pos, target.pos, move, PLAIN_TURN] },
    ...(op === undefined ? [] : [op]),
    { command: 'SC_DAMAGE_PLURAL', args: [1, kind, move], bytes: [target.monId] },
    ...(event.crit === true ? [message(scene, GEN5_LINES.critical, [])] : []),
    ...(event.hp.hp === 0 ? [{ command: 'SC_FAINT', args: [target.monId] }] : []),
  ]
}

/** After the loop: ServerDisplay_EffectivenessMessage with the first hit's effectiveness that is
 * not plain (BtlFlowHitWork_SetEffectiveness), the same lines as a single hit's, then the hit
 * count's line with the count. */
function counted(scene: EffectScene, multi: MultiHit): ServerCommand[] {
  const effectiveness = multi.hits.find((one) => one.effectiveness !== undefined)?.effectiveness
  const line = effectiveness === 'super' ? GEN5_LINES.superEffective : GEN5_LINES.notVeryEffective
  return [
    ...(effectiveness === undefined ? [] : [message(scene, line, [])]),
    message(scene, GEN5_EFFECT_LINES.hitCount, [multi.count.hits]),
  ]
}

/** The multi-hit's sequences: its hits and its count, in an action whose multi-hit plays. */
export const MULTI_HIT_SEQUENCES = {
  damage: (scene, event) => {
    const multi = multiHitOf(scene.action)
    return multi?.hits.includes(event) === true ? hit(scene, event, multi) : undefined
  },
  hitCount: (scene, event) => {
    const multi = multiHitOf(scene.action)
    return multi?.count === event ? counted(scene, multi) : undefined
  },
} as const satisfies Sequences

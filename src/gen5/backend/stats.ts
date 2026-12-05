// The server's sequences of a stat stage change and of a stat at its limit (#109), and of Belly
// Drum's raise and HP cost (#162), in the order pokebw2's src/battle/btl_server_flow.c puts them
// into the queue. Each line goes out as its base label; the game picks the stat's name, the degree
// and the row from the arguments (FormatStatChange, FormatStatLimit in btl_string.c). Pure: every
// number of the game comes in from build/gen5/bw2.json.
import type { ServerCommand } from '../server-cmd.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { GEN5_STAGE } from './effect-names.ts'
import {
  battleConstant,
  type EffectScene,
  message,
  type Sequences,
  simpleHp,
} from './effect-scene.ts'
import { sameRef } from './hits.ts'
import { causeId, effectId } from './names.ts'
import type { EventOf } from './rules.ts'

/** A raise's ops in ServerDisplay_StatChange: the stage op and the stage's effect, each with the mon
 * ID, the stat and the stages (`change`). */
export const raiseOps = (monId: number, change: readonly number[]): ServerCommand[] =>
  ['SC_OP_RAISE_STAT_STAGE', 'SC_STAT_UP_EFFECT'].map((command) => ({
    command,
    args: [monId, ...change],
  }))

/** HandlerBellyDrum's raise: the ops with no line of their own, then the handler's line. */
function bellyDrum(scene: EffectScene, event: EventOf<'statChange'>, monId: number) {
  const change = [battleConstant(scene, GEN5_STAGE[event.stat]), event.stages]
  return [...raiseOps(monId, change), message(scene, LINES.bellyDrum, [monId])]
}

/** Belly Drum's HP cost, the damage of its user: BattleHandler_ChangeHP moves the HP and the gauge,
 * with no hit. */
function bellyDrumCost(scene: EffectScene, event: EventOf<'damage'>): ServerCommand[] | undefined {
  const [move] = scene.action
  const who = scene.state.inPlace(event.who)
  const drums = move?.kind === 'move' && effectId('move', move.move) === 'bellydrum'
  if (who === undefined || !drums || event.cause !== undefined) return undefined
  return sameRef(move.user, event.who) ? simpleHp(scene, event.who, event.hp, who.monId) : undefined
}

/** ServerDisplay_StatChange: the stage op, the stage's effect and the line, each with the mon ID,
 * the stat and the stages; a raise by the context of none, as a move's own raise. A stat change
 * that an ability or an item names in the log waits for its own sequence; Belly Drum's has its own
 * line. */
function statChange(scene: EffectScene, event: EventOf<'statChange'>): ServerCommand[] | undefined {
  const who = scene.state.inPlace(event.who)
  if (who === undefined) return undefined
  if (causeId('move', event.cause) === 'bellydrum') return bellyDrum(scene, event, who.monId)
  if (event.cause !== undefined) return undefined
  const change = [battleConstant(scene, GEN5_STAGE[event.stat]), Math.abs(event.stages)]
  const args = [who.monId, ...change]
  if (event.stages > 0)
    return [...raiseOps(who.monId, change), message(scene, LINES.statRose, args)]
  return [
    { command: 'SC_OP_LOWER_STAT_STAGE', args },
    { command: 'SC_STAT_DOWN_EFFECT', args },
    message(scene, LINES.statFell, args),
  ]
}

/** ServerDisplay_StatChangeLimit: the line that the stat will not go higher, or lower, with the
 * mon ID and the stat. */
function statLimit(scene: EffectScene, event: EventOf<'statLimit'>): ServerCommand[] | undefined {
  const who = scene.state.inPlace(event.who)
  if (who === undefined) return undefined
  const line = event.direction === 'up' ? LINES.statWontRise : LINES.statWontFall
  return [message(scene, line, [who.monId, battleConstant(scene, GEN5_STAGE[event.stat])])]
}

/** The stat sequences by the kind of event they write. */
export const STAT_SEQUENCES = {
  statChange,
  statLimit,
  damage: bellyDrumCost,
} as const satisfies Sequences

// The server's sequence of a move that hits one target more than once (#162), in the order
// pokebw2's ServerControl_DamageMultiHit (src/battle/btl_server_flow.c) puts it into the queue: the
// move's reserved animation stays empty (moves.ts), each hit puts its own SC_MOVE_ANIM and then the
// damage list of ServerControl_DamageListCore (the HP drop, the hit's sound, a critical hit's line,
// the target's reactions, and SC_FAINT with no line where the hit knocks the target out); after the
// loop the effectiveness line once, the hit count's line, and the fainted line. One rule serves
// both orders a log puts the knock-out in (#202): Generations 1 to 4 log the count and then the
// faint, Generation 5 the faint, with Destiny Bond's where it takes the user down, and then the
// count. The log's faint of the target writes nothing (faints.ts). Between two hits the target's
// Sitrus Berry or another item that restores its HP, its Air Balloon and its raising ability,
// Justified for one, play (items.ts, ability-raises.ts), as the loop runs them, and so do a
// weakening berry and an endured hit (hit-items.ts); a Gem of the user goes first. So does a status
// by an ability with its pop-up and its run (ability-status.ts, #224), which after the hit that
// knocks the target out comes before its SC_FAINT. A multi-hit with any other event before its
// count waits whole (moves.ts). Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import { PLAIN_TURN } from '../moment.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { isRaiseOfTarget } from './ability-raises.ts'
import { ABILITY_STATUS_SEQUENCES, inRun } from './ability-status.ts'
import type { Action } from './blocks.ts'
import { GEN5_EFFECT_LINES } from './effect-lines.ts'
import { type EffectScene, message, sequenceCommands, type Sequences } from './effect-scene.ts'
import { fall, faintedLine, isDestinyBondTaking } from './faints.ts'
import { besideHit, gemOf, hitAwaited } from './hit-items.ts'
import { sameRef } from './hits.ts'
import { isBalloonPop, isHpItem, ITEM_SEQUENCES } from './items.ts'
import { GEN5_LINES } from './lines.ts'
import { gen5Move, isHeldCall } from './names.ts'
import type { EventOf } from './rules.ts'

/** A multi-hit that plays: its move, its hits in order, its hit count, and where the last hit
 * knocks the target out the event that ends that hit: the hit itself, the pop it caused, or the last
 * event of an ability's status that answered it. */
interface MultiHit {
  readonly move: EventOf<'move'>
  readonly hits: readonly EventOf<'damage'>[]
  readonly count: EventOf<'hitCount'>
  readonly knockOut?: ScriptEvent
}

/** Whether `event` is a hit of the move on `target`: a hit with no cause. */
const isHitOn = (event: ScriptEvent, target: PokemonRef): event is EventOf<'damage'> =>
  event.kind === 'damage' && event.cause === undefined && sameRef(event.who, target)

/** Whether `event` is a reaction of `target`'s own that the server puts inside its loop: the Air
 * Balloon's pop (ServerControl_DamageReaction) or an item that restores its HP
 * (ServerControl_CheckItemReaction);
 * a raising ability's reaction is `isRaiseOfTarget`'s. */
const isReactionOf = (event: ScriptEvent, target: PokemonRef): boolean =>
  (isBalloonPop(event) || isHpItem(event)) && sameRef(event.who, target)

const isFaintOf = (event: ScriptEvent | undefined, who: PokemonRef): boolean =>
  event?.kind === 'faint' && sameRef(event.who, who)

/** Whether `falls`, the events between a knock-out and its hit count, are those that the server
 * puts inside its loop: none, or the target's faint, alone or with Destiny Bond's line and the
 * faint of the move's user (HandlerDestinyBondDamage). */
function fallsInLoop(falls: Action, target: PokemonRef, user: PokemonRef): boolean {
  const [faint, bond, last, ...more] = falls
  if (faint === undefined) return true
  if (!isFaintOf(faint, target) || more.length > 0) return false
  if (bond === undefined) return true
  return isDestinyBondTaking(bond) && sameRef(target, bond.who) && isFaintOf(last, user)
}

/** The move that opens `action` and its hit count, with the events between them: those of the
 * server's loop up to the first faint, and the falls from it on. */
function partsOf(action: Action) {
  const [move] = action
  const at = action.findIndex((event) => event.kind === 'hitCount')
  const count = action[at]
  if (move?.kind !== 'move' || count?.kind !== 'hitCount') return undefined
  const between = action.slice(1, at)
  const faintAt = between.findIndex((event) => event.kind === 'faint')
  const end = faintAt === -1 ? between.length : faintAt
  return { move, count, loop: between.slice(0, end), falls: between.slice(end) }
}

/**
 * The multi-hit that opens `action` and plays, or undefined: between its move and its hit count
 * stand its hits, the target's reactions and the runs of an ability's status among them, and the
 * falls after a knock-out alone, and the
 * move waits as no called move (names.ts' `isHeldCall`: its user's own or Sleep Talk's call).
 */
export function multiHitOf(action: Action): MultiHit | undefined {
  const parts = partsOf(action)
  if (parts === undefined || isHeldCall(parts.move)) return undefined
  const { move, count, loop, falls } = parts
  const target = count.who
  const inLoop = (event: ScriptEvent, at: number) =>
    isHitOn(event, target) ||
    isReactionOf(event, target) ||
    isRaiseOfTarget(loop, at, target) ||
    // `loop` starts after the move, at the action's second event.
    inRun(action, at + 1) ||
    sameRef(target, hitAwaited(loop, event)?.who) ||
    (at === 0 && event === gemOf(action))
  if (!loop.every(inLoop)) return undefined
  const hits = loop.filter((event) => isHitOn(event, target))
  const last = hits.at(-1)
  if (last === undefined) return undefined
  if (last.hp.hp > 0) return falls.length === 0 ? { move, hits, count } : undefined
  if (!fallsInLoop(falls, target, move.user)) return undefined
  return { move, hits, count, knockOut: loop.at(-1) ?? last }
}

/** One hit: SC_MOVE_ANIM with the plain look, what weakens the hit, ServerDisplay_Damage's HP drop
 * and SC_DAMAGE_PLURAL with the hit's sound and the target's mon ID as a byte, and the critical
 * hit's line (ServerDisplay_CriticalHitMessage), then what the target endures it by (hit-items.ts). */
function hit(scene: EffectScene, event: EventOf<'damage'>, multi: MultiHit): ServerCommand[] {
  const user = scene.state.placed(multi.move.user, event.line)
  const target = scene.state.placed(event.who, event.line)
  const move = gen5Move(multi.move.move)
  const op = scene.state.hpTo(event.who, event.hp)
  const kind = scene.numbers.flow.damageKinds[event.effectiveness ?? 'plain']
  const { before, after } = besideHit(scene, event)
  return [
    { command: 'SC_MOVE_ANIM', args: [user.pos, target.pos, move, PLAIN_TURN] },
    ...before,
    ...(op === undefined ? [] : [op]),
    { command: 'SC_DAMAGE_PLURAL', args: [1, kind, move], bytes: [target.monId] },
    ...(event.crit === true ? [message(scene, GEN5_LINES.critical, [])] : []),
    ...after,
  ]
}

/** After the loop: ServerDisplay_EffectivenessMessage with the first hit's effectiveness that is
 * not plain (BtlFlowHitWork_SetEffectiveness), the same lines as a single hit's, then the hit
 * count's line with the count, and the fainted line of a target that the last hit knocked out. */
function counted(scene: EffectScene, multi: MultiHit): ServerCommand[] {
  const effectiveness = multi.hits.find((one) => one.effectiveness !== undefined)?.effectiveness
  const line = effectiveness === 'super' ? GEN5_LINES.superEffective : GEN5_LINES.notVeryEffective
  const target = scene.state.placed(multi.count.who, multi.count.line)
  return [
    ...(effectiveness === undefined ? [] : [message(scene, line, [])]),
    message(scene, GEN5_EFFECT_LINES.hitCount, [multi.count.hits]),
    ...(multi.knockOut === undefined ? [] : [faintedLine(scene, target.monId)]),
  ]
}

/** `commands` of `event`, and the target's fall after them where `event` ends the hit that knocks
 * it out: ServerControl_DamageListCore runs ServerControl_CheckFainted after the reactions. */
function withFall(
  scene: EffectScene,
  event: ScriptEvent,
  multi: MultiHit,
  commands: readonly ServerCommand[],
): ServerCommand[] {
  if (event !== multi.knockOut) return [...commands]
  const { who, line } = multi.count
  return [...commands, ...fall(scene, { ...scene.state.placed(who, line), ref: who })]
}

/** An event of an ability's run that ends the hit that knocks the target out: its own commands,
 * then the fall. Every other event of a run plays by ability-status.ts. */
function lastOfRun(scene: EffectScene, event: ScriptEvent): ServerCommand[] | undefined {
  const multi = multiHitOf(scene.action)
  if (multi?.knockOut !== event) return undefined
  const commands = sequenceCommands(ABILITY_STATUS_SEQUENCES, scene, event)
  return commands && withFall(scene, event, multi, commands)
}

/** The multi-hit's sequences: its hits, the pop or the ability's run that ends a knock-out, and its
 * count, in an action whose multi-hit plays. Any other reaction plays by its own module. */
export const MULTI_HIT_SEQUENCES = {
  damage: (scene, event) => {
    const multi = multiHitOf(scene.action)
    if (multi?.hits.includes(event) !== true) return undefined
    return withFall(scene, event, multi, hit(scene, event, multi))
  },
  itemEnd: (scene, event) => {
    const multi = multiHitOf(scene.action)
    if (multi?.knockOut !== event) return undefined
    const pop = sequenceCommands(ITEM_SEQUENCES, scene, event)
    return pop && withFall(scene, event, multi, pop)
  },
  status: lastOfRun,
  cureStatus: lastOfRun,
  effectActivate: lastOfRun,
  immune: lastOfRun,
  fail: lastOfRun,
  block: lastOfRun,
  hitCount: (scene, event) => {
    const multi = multiHitOf(scene.action)
    return multi?.count === event ? counted(scene, multi) : undefined
  },
} as const satisfies Sequences

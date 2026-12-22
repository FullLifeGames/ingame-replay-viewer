// How a move opens in Black 2 (#107, #108, #202): its line, as ServerControl_Fight puts it, a Gem
// its user spends on it (hit-items.ts), and its look, which ServerControl_ExecuteMove reserves.
// Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import { stillMoveTarget } from '../../script/synchronize.ts'
import type { EffectNumbers, FlowNumbers } from '../bw2-flow-numbers.ts'
import { PLAIN_TURN } from '../moment.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { absorbs, metFirst } from './absorb.ts'
import type { Action } from './blocks.ts'
import { chargeCommands, type Charge, type ChargeScene, opensRelease } from './charge.ts'
import { isSafeguard } from './field.ts'
import { freeHeld, type HiddenScene } from './hidden.ts'
import { gemCommands, gemOf, type HitItemScene } from './hit-items.ts'
import type { PlayedMove } from './hits.ts'
import { multiHitOf } from './multi-hit.ts'
import { gen5 } from './names.ts'
import type { EventOf } from './rules.ts'
import { steals } from './swap.ts'

/** The numbers a move's opening takes. */
interface OpenNumbers {
  readonly effects: Pick<EffectNumbers, 'noEffectAbilities' | 'stealLook'>
  readonly flow: Pick<FlowNumbers, 'chargeRelease'>
}

/** The kinds of event after a move that mean the server took its target out. */
const NO_TARGET_LEFT: ReadonlySet<ScriptEvent['kind']> = new Set(['miss', 'immune', 'fail'])

/** A block by Protect, Detect, Wide Guard, Quick Guard or another protection Gen 5 has: the moves
 * @pkmn's Gen 5 data marks as stalling moves. The script reads Showdown's
 * `-activate|…|move: Protect` as a block, and Detect's under Protect's name. The logs of Gen 2 to 4
 * write Protect's with no `move:`, and every log Quick Guard's (#225); no ability or item has the
 * name of a stalling move. Endure, the one other stalling move, is no block. */
function isProtection(event: ScriptEvent): boolean {
  return (
    event.kind === 'block' &&
    (event.effect.kind ?? 'move') === 'move' &&
    gen5.moves.get(event.effect.name)?.stallingMove === true
  )
}

/** Whether `next`, the first event a move meets, shows that the server took its one target out. */
const takenOut = (next: ScriptEvent | undefined): boolean =>
  next !== undefined && (NO_TARGET_LEFT.has(next.kind) || isProtection(next) || isSafeguard(next))

/** The look of a move's animation: the release's where the move ends its charge (charge.ts),
 * Thief's where it takes an item (swap.ts, #162), else the plain one. */
export function lookOf(action: Action, { effects, flow }: OpenNumbers): number {
  if (opensRelease(action)) return flow.chargeRelease
  return steals(action) ? effects.stealLook : PLAIN_TURN
}

/** Whether `event` is a status move's effect on a Pokémon. */
const isEffect = (event: ScriptEvent): boolean =>
  event.kind === 'status' ||
  event.kind === 'effectStart' ||
  (event.kind === 'statChange' && event.stages !== 0)

/** Whether `action` opens with a spread status move that took hold of a Pokémon it lists:
 * ServerControl_ExecuteMove fills the place it reserved after the move's line once an effect
 * enables the look. A damaging spread move shows its look with its first hit (spread.ts). */
function statusSpreadShows([first, ...rest]: Action): boolean {
  const status = first?.kind === 'move' && gen5.moves.get(first.move)?.category === 'Status'
  return status && (first.spread?.length ?? 0) > 0 && rest.some(isEffect)
}

/** A spread move's place as it opens: filled for a status move that took hold, with no target
 * position. */
function spreadAnim(action: Action, move: PlayedMove, posNone: number, look: number) {
  const args = [move.user.pos, posNone, move.move, look]
  return statusSpreadShows(action) ? [{ command: 'SC_MOVE_ANIM', args }] : []
}

/** The SC_MOVE_ANIM that ServerControl_ExecuteMove reserves and ServerControl_PutMoveAnimation
 * fills, with its look (`lookOf`). The event it meets first is the one after its line, or after the
 * line of an ability that drew it. A spread status move's names no target position
 * (`statusSpreadShows`). It stays empty for a move with no animation, a damaging spread move,
 * whose look comes with its first hit (spread.ts), a multi-hit whose hits put their own
 * (multi-hit.ts, #162), a miss, and a move whose first event after it shows that the server took
 * its one target out: a miss (ServerControl_RemoveHiddenTargets,
 * ServerControl_RemoveMissedTargets), an immunity (ServerControl_CheckMoveEffectiveness), a
 * protection's block or an ability that takes the move in at ServerControl_RemoveNoEffectTargets'
 * BTL_EVENT_CHECK_NO_EFFECT_3 (absorb.ts, #142), a status that Safeguard keeps off
 * (ServerControl_SimpleCondition, #162), or a failure (no target left). */
function moveAnim(action: Action, move: PlayedMove, numbers: OpenNumbers): ServerCommand[] {
  const [first] = action
  const next = metFirst(action)
  const look = lookOf(action, numbers)
  if (move.spread !== undefined) return spreadAnim(action, move, move.spread.posNone, look)
  const quiet =
    (first?.kind === 'move' &&
      ((first.still === true && stillMoveTarget(first, action) === undefined) ||
        multiHitOf(action) !== undefined ||
        first.miss === true ||
        absorbs(first, next, numbers.effects.noEffectAbilities))) ||
    takenOut(next)
  if (quiet) return []
  const args = [move.user.pos, move.target.pos, move.move, look]
  return [{ command: 'SC_MOVE_ANIM', args }]
}

/** ServerControl_Fight's SC_MOVE_MSG, the release of the target that the user's Sky Drop holds,
 * which HandlerSkyDropRelease runs ahead of the hit, then the move's look, which waits for the
 * Gem's own event where the user spends one (`gemOpening`). */
function moveCommands(scene: OpenScene, action: Action, move: PlayedMove): ServerCommand[] {
  const { monId } = move.user
  const message = { command: 'SC_MOVE_MSG', args: [monId, move.move] }
  const look = gemOf(action) === undefined ? moveAnim(action, move, scene.numbers) : []
  return [message, ...freeHeld(scene, monId), ...look]
}

/** What a move's opening takes: the scene of its hit's items and of its charge, and who is hidden.
 * */
type OpenScene = HitItemScene & ChargeScene & HiddenScene & { readonly numbers: OpenNumbers }

/** A move as it opens: its action, its places and its charge, if any. */
interface OpenedMove {
  readonly action: Action
  readonly move: PlayedMove
  readonly charge: Charge | undefined
}

/** A Gem's commands (hit-items.ts), then the look that waited for them: the release's of a charge
 * skip (`-anim`), or the move's own. */
function gemOpening(
  scene: OpenScene,
  { action, move, charge }: OpenedMove,
  gem: EventOf<'itemEnd'>,
): ServerCommand[] {
  const [first] = action
  const release = action.find((event) => event.kind === 'anim')
  const look =
    charge && release
      ? (chargeCommands(scene, release, move, charge) ?? [])
      : moveAnim(action, move, scene.numbers)
  return [...(first?.kind === 'move' ? gemCommands(scene, gem, first.move) : []), ...look]
}

/** Whether `event` belongs to the opening of `action`'s move: its line, its charge's line and
 * look, or the Gem its user spends on it. */
export const isOpening = (action: Action, event: ScriptEvent): boolean =>
  event.kind === 'move' ||
  event.kind === 'prepare' ||
  event.kind === 'anim' ||
  event === gemOf(action)

/** The commands of an event of a move's opening (`isOpening`), or undefined where it has none: a
 * charge's line or look that charge.ts does not play. */
export function openingCommands(
  scene: OpenScene,
  opened: OpenedMove,
  event: ScriptEvent,
): ServerCommand[] | undefined {
  const { action, move, charge } = opened
  if (event.kind === 'move') return moveCommands(scene, action, move)
  if (event.kind === 'itemEnd') return gemOpening(scene, opened, event)
  const charges = event.kind === 'prepare' || event.kind === 'anim'
  return charges && charge ? chargeCommands(scene, event, move, charge) : undefined
}

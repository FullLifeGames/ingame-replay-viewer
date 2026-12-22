// A two-turn move's charge (#110, #225), in the order of pokebw2's src/battle/btl_server_flow.c.
// ServerDisplay_MoveMessage puts the move line; then ServerControl_CheckChargeTurn runs
// ServerControl_StartChargeTurn: the charge's line by the move's handler (charge-lines.ts),
// SC_MOVE_ANIM with the plain look, and SC_SET_MON_VISIBLE for a user that leaves its place, and
// for the target that Sky Drop takes up with it. Skull Bash's handler puts its line after the look,
// and its raise follows as the log's own event. The simulator logs the move line [still], then
// -prepare; Sky Drop's names its target there. No other first turn names one, so the look aims at
// the first foe that stands, and a release that the log brings a turn later changes nothing of it.
// Solar Beam in sun fires in the turn it charges: the log adds -anim of the same move, then the
// hit. ServerControl_CheckChargeTurn, with the skip flag that HandlerSolarBeamSunCheck sets, sets
// the look's index after the charge's look, which ServerControl_PutMoveAnimation sends before the
// hit. A Power Herb's skip and a move with no charge in Gen 5 wait as unplayed.
// The release a turn after the charge turn plays (#159): the move line, the release of Sky Drop's
// target (hidden.ts), the release's look and the hit, then ServerControl_Fight shows the user. The
// conditions of the charge and of Sky Drop's target are not sent: with them the client would answer
// the menu of a Pokémon in the air by itself (AutoSelectAction, btl_client.c) with a move that no
// command of ours names. Pure: every number of the game comes in from build/gen5/bw2.json.
import type { ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { FlowNumbers } from '../bw2-flow-numbers.ts'
import type { TextNumbers } from '../bw2-numbers.ts'
import { PLAIN_TURN } from '../moment.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState } from './battle-state.ts'
import type { Action, Written } from './blocks.ts'
import { CHARGE_STARTS, type ChargeStart, SKY_DROP } from './charge-lines.ts'
import { brokenCharge, freeHeld, type HiddenScene, hideMon, showMon } from './hidden.ts'
import type { PlayedMove } from './hits.ts'
import { lineId } from './lines.ts'
import { effectId, isChargeRelease } from './names.ts'
import type { EventOf } from './rules.ts'

/** The moves that sun fires in the turn they charge (HandlerSolarBeamSunCheck). */
export const SUN_SKIPS: readonly string[] = ['solarbeam']

/** A charge that plays: how the move starts it, whether it takes its target up (Sky Drop), and the
 * target that the log names: the release's (`-anim`) for a skip, else -prepare's. */
export interface Charge {
  readonly start: ChargeStart
  readonly takesUp: boolean
  readonly target: PokemonRef | undefined
}

const sameRef = (a: PokemonRef, b: PokemonRef) => a.side === b.side && a.index === b.index

/** Whether `event` is a -prepare or -anim of `move`'s move by its user. */
const ofMove = (event: ScriptEvent, move: EventOf<'move'>) =>
  (event.kind === 'prepare' || event.kind === 'anim') &&
  event.move === move.move &&
  sameRef(event.user, move.user)

/** Whether `event` is the release of `move`: its -anim, which neither misses nor lacks a target. */
function isRelease(
  event: ScriptEvent | undefined,
  move: EventOf<'move'>,
): event is EventOf<'anim'> {
  return (
    event?.kind === 'anim' && event.miss !== true && event.notarget !== true && ofMove(event, move)
  )
}

/** The [still] move and its -prepare that `action` opens with, else undefined. */
function openingOf([move, prepare]: Action) {
  if (move?.kind !== 'move' || move.still !== true) return undefined
  return prepare?.kind === 'prepare' && ofMove(prepare, move) ? { move, prepare } : undefined
}

/** The charge that `action` opens with: a [still] move and its -prepare, alone for a turn the move
 * spends, or with the release after them for a skip in sun. Undefined for any other action, for a
 * skip by a Power Herb and for a move whose charge Gen 5 lacks. */
export function chargeOf(action: Action): Charge | undefined {
  const opening = openingOf(action)
  if (opening === undefined) return undefined
  const { move, prepare } = opening
  const [, , next] = action
  const id = effectId('move', move.move) ?? ''
  const start = CHARGE_STARTS[id]
  if (start === undefined) return undefined
  const takesUp = id === SKY_DROP
  if (!action.some((event) => event.kind === 'anim')) {
    return { start, takesUp, target: prepare.target }
  }
  const skips = SUN_SKIPS.includes(id) && isRelease(next, move)
  return skips ? { start, takesUp, target: next.target } : undefined
}

/** What the charge's commands take: the lines and the flow's numbers. */
export interface ChargeScene {
  readonly numbers: { readonly text: TextNumbers; readonly flow: FlowNumbers }
}

/** ServerControl_StartChargeTurn: the charge's line and the plain look, in the move's order, then
 * who goes out of sight. The line names the user, and the target that Sky Drop takes up. Showdown
 * lets No Guard take up a Pokémon that holds another one, which the game does not
 * (ServerControl_SkyDropCatch): the log says nothing of the one let go, so it is freed here. */
function startCommands(
  scene: ChargeScene & HiddenScene,
  { user, target, move }: PlayedMove,
  { start, takesUp }: Charge,
): ServerCommand[] {
  const both = takesUp ? [user.monId, target.monId] : [user.monId]
  const line = {
    command: 'SC_MSG_SET',
    message: lineId(scene.numbers.text, start.line),
    args: both,
  }
  const look = { command: 'SC_MOVE_ANIM', args: [user.pos, target.pos, move, PLAIN_TURN] }
  return [
    ...(start.lineAfterLook ? [look, line] : [line, look]),
    ...(start.hides ? both.map(hideMon) : []),
    ...(takesUp ? freeHeld(scene, target.monId) : []),
  ]
}

/** The commands of a charge's -prepare (`startCommands`) or of a skip's -anim, the release's look;
 * undefined for every other event. */
export function chargeCommands(
  scene: ChargeScene & HiddenScene,
  event: ScriptEvent,
  move: PlayedMove,
  charge: Charge,
): ServerCommand[] | undefined {
  if (event.kind === 'prepare') return startCommands(scene, move, charge)
  if (event.kind !== 'anim') return undefined
  const args = [move.user.pos, move.target.pos, move.move, scene.numbers.flow.chargeRelease]
  return [{ command: 'SC_MOVE_ANIM', args }]
}

/** Whether `action` opens with a release a turn after its charge turn. */
export const opensRelease = ([move]: Action): boolean =>
  move?.kind === 'move' && isChargeRelease(move)

/** The mon ID of the Pokémon that acts in `action`, or could not, where it is out of sight. */
export function hiddenActor(
  state: Pick<BattleState, 'hidden' | 'monIdOf'>,
  [first]: Action,
): number | undefined {
  const actor = first?.kind === 'move' ? first.user : first?.kind === 'cant' ? first.who : undefined
  const monId = actor && state.monIdOf(actor)
  return monId !== undefined && state.hidden.has(monId) ? monId : undefined
}

/** What ServerControl_Fight puts after ServerControl_ExecuteMove for the turn flag that a charge's
 * end sets (ServerControl_CheckChargeTurn, ServerControl_ClearChargeState). A release that plays
 * shows its user, and so does the action of a Pokémon that was out of sight as it began (`actor`):
 * it could not act, or its release waits whole. A charge skip sets the flag too; its one move,
 * Solar Beam, never hides its user, so it plays without. */
export function chargeEnd(
  scene: HiddenScene,
  action: Action,
  { move, actor }: { readonly move: PlayedMove | undefined; readonly actor: number | undefined },
): ServerCommand[] {
  if (opensRelease(action) && move) return [showMon(move.user.monId)]
  return actor === undefined ? [] : brokenCharge(scene, actor)
}

/** The action `written` with `commands` at its end: after the last event that writes, or on the
 * last one where none does. */
export function endedBy(
  written: readonly Written[],
  commands: readonly ServerCommand[],
): Written[] {
  if (commands.length === 0) return [...written]
  const last = written.findLastIndex((one) => one.commands.length > 0)
  const at = last === -1 ? written.length - 1 : last
  return written.map((one, i) =>
    i === at ? { ...one, commands: [...one.commands, ...commands] } : one,
  )
}

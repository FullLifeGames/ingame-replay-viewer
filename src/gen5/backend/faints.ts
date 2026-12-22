// The server's sequence of a faint (#108, lane plan D5), in the order pokebw2's
// src/battle/btl_server_flow.c puts it into the queue. Each way down goes through
// ServerControl_CheckFainted, which records whose faint it put (`faintRecorded`) and puts none
// twice. So do the sequences here: each way down asks the battle state whether the Pokémon fell
// already (`fallen`, battle-state.ts, #202), and no other module writes SC_FAINT. The battle state
// marks the Pokémon fainted at the log's faint (moves.ts). Pure: every number of the game comes in
// from build/gen5/bw2.json.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import type { EffectNumbers, FlowNumbers } from '../bw2-flow-numbers.ts'
import type { TextNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState, Standing } from './battle-state.ts'
import { freeHeld } from './hidden.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { causeId } from './names.ts'
import type { EventOf } from './rules.ts'
import { faintClear } from './traps.ts'

/** The numbers a faint takes. */
interface FaintNumbers {
  readonly text: TextNumbers
  readonly flow: FlowNumbers
  readonly effects: Pick<EffectNumbers, 'trappingMoves'>
}

/** What the sequences take: the battle state, the lines, the flow's numbers and the trapping moves,
 * and the script's events with the index of the event that faints the Pokémon. */
interface FaintScene {
  readonly state: Pick<BattleState, 'fallen' | 'standing' | 'hidden' | 'seals'>
  readonly numbers: FaintNumbers
  readonly events: readonly ScriptEvent[]
  readonly at: number
}

/** What the writer hands a faint of the log: the battle state, the numbers and the script. */
interface LoggedScene {
  readonly state: BattleState
  readonly numbers: FaintNumbers
  readonly script: Pick<BattleScript, 'events'>
}

/** ServerDisplay_FaintPokemon's SC_OP_ZERO_HP and SC_FAINT_HP_GAUGE, with the flag that
 * ServerControl_FaintPokemon passes. */
const zeroHp = (numbers: FaintNumbers, monId: number): ServerCommand[] => [
  { command: 'SC_OP_ZERO_HP', args: [monId] },
  { command: 'SC_FAINT_HP_GAUGE', args: [monId, numbers.flow.faintGaugeFlag] },
]

/** The fainted line of ServerControl_CheckFainted and of ServerControl_DamageMultiHit. */
export const faintedLine = (
  { numbers }: { readonly numbers: Pick<FaintNumbers, 'text'> },
  monId: number,
): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(numbers.text, GEN5_LINES.fainted),
  args: [monId],
})

/** ServerControl_CheckFainted without its line, for a multi-hit's target (`multiHitTargetId`),
 * whose line waits for the hit count: SC_FAINT, then the clear of
 * ServerControl_ClearMonDependentEffects: the target that its Sky Drop held (hidden.ts, #225), and
 * where it holds another one by a trap or a bind (traps.ts, #195). For a Pokémon that has not
 * fallen: `checkFainted` asks that, and a multi-hit's knock-out is its target's first fall. */
export const fall = (scene: FaintScene, fainting: Standing): ServerCommand[] => [
  { command: 'SC_FAINT', args: [fainting.monId] },
  ...freeHeld(scene, fainting.monId),
  ...faintClear(scene, fainting),
]

/** ServerControl_CheckFainted: the fainted line, then the fall. Nothing for a Pokémon that fell
 * already. */
const checkFainted = (scene: FaintScene, fainting: Standing): ServerCommand[] =>
  scene.state.fallen(fainting.ref)
    ? []
    : [faintedLine(scene, fainting.monId), ...fall(scene, fainting)]

/** ServerControl_FaintPokemon, which a handler's faint goes through (BattleHandler_Faint): the HP to
 * zero even where the hit took it already, then the faint. Nothing for a Pokémon that fell
 * already. */
export const faintPokemon = (scene: FaintScene, fainting: Standing): ServerCommand[] =>
  scene.state.fallen(fainting.ref)
    ? []
    : [...zeroHp(scene.numbers, fainting.monId), ...checkFainted(scene, fainting)]

/** Whether `event` is Destiny Bond taking the attacker down (`-activate|…|move: Destiny Bond`). */
export const isDestinyBondTaking = (
  event: ScriptEvent | undefined,
): event is EventOf<'effectActivate'> =>
  event?.kind === 'effectActivate' && causeId('move', event.effect) === 'destinybond'

/** Whether `event` is Perish Song's count of 0 with its line, which faints its Pokémon at once
 * (ConditionCuredPerishSong, conditions.ts). */
export const isPerishEnd = (event: ScriptEvent | undefined): boolean =>
  event?.kind === 'effectStart' &&
  event.effect.name === 'perish0' &&
  event.silent !== true &&
  event.cause === undefined

/**
 * The commands of the log's faint of a Pokémon in place:
 * - when the game still holds HP for it, as after Explosion or for the attacker that Destiny Bond
 *   takes down: ServerControl_FaintPokemon's (`faintPokemon`);
 * - after a hit to 0, whose HP op took the HP already: ServerControl_CheckFainted's alone, which
 *   puts no gauge command after SC_FAINT;
 * - none where an event before it put the Pokémon's SC_FAINT: a multi-hit's last hit
 *   (multi-hit.ts), Destiny Bond's activation in the logs of Generations 2 to 4, or Perish Song's
 *   count of 0 (conditions.ts).
 * Throws by name when the game does not hold the Pokémon in place (lane plan D1).
 */
export function faintCommands(
  { state, numbers, script }: LoggedScene,
  event: EventOf<'faint'>,
): ServerCommand[] {
  const { events } = script
  const scene = { state, numbers, events, at: events.indexOf(event) }
  const fainting = { ...state.placed(event.who, event.line), ref: event.who }
  return state.hpOf(event.who) === 0 ? checkFainted(scene, fainting) : faintPokemon(scene, fainting)
}

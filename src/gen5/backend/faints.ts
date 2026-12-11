// The server's sequence of a faint (#108, lane plan D5), in the order pokebw2's
// src/battle/btl_server_flow.c puts it into the queue. The battle state marks the Pokémon fainted
// after the sequence (moves.ts). Pure: every number of the game comes in from
// build/gen5/bw2.json.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import type { PokemonRef } from '../../script/types.ts'
import type { EffectNumbers, FlowNumbers } from '../bw2-flow-numbers.ts'
import type { TextNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { BattleState } from './battle-state.ts'
import { sameRef } from './hits.ts'
import { GEN5_LINES, lineId } from './lines.ts'
import { multiHitAt } from './multi-hit.ts'
import { causeId } from './names.ts'
import type { EventOf } from './rules.ts'
import { faintClear } from './traps.ts'

/** The numbers a faint takes. */
interface FaintNumbers {
  readonly text: TextNumbers
  readonly flow: FlowNumbers
  readonly effects: Pick<EffectNumbers, 'trappingMoves'>
}

/** What the sequence takes: the battle state, the lines, the flow's numbers and the trapping
 * moves, and the script's events. */
export interface FaintScene {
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
const faintedLine = (numbers: FaintNumbers, monId: number): ServerCommand => ({
  command: 'SC_MSG_SET',
  message: lineId(numbers.text, GEN5_LINES.fainted),
  args: [monId],
})

/** ServerControl_CheckFainted's fainted line and SC_FAINT. */
const checkFainted = (numbers: FaintNumbers, monId: number): ServerCommand[] => [
  faintedLine(numbers, monId),
  { command: 'SC_FAINT', args: [monId] },
]

/** ServerControl_FaintPokemon, which a handler's faint goes through (BattleHandler_Faint): the HP to
 * zero even where the hit took it already, then the faint. */
export const faintPokemon = (numbers: FaintNumbers, monId: number): ServerCommand[] => [
  ...zeroHp(numbers, monId),
  ...checkFainted(numbers, monId),
]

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

/** Whether `who`'s count of 0 stands among the events before `at` since the last turn's start. */
function perishedThisTurn(events: readonly ScriptEvent[], at: number, who: PokemonRef): boolean {
  for (const event of events.slice(0, at).reverse()) {
    if (event.kind === 'turn') return false
    if (event.kind === 'effectStart' && isPerishEnd(event) && sameRef(event.who, who)) return true
  }
  return false
}

/**
 * The commands of a faint of a Pokémon in place:
 * - when the game still holds HP for it, as after Explosion or a count of Perish Song:
 *   ServerDisplay_FaintPokemon's SC_OP_ZERO_HP and SC_FAINT_HP_GAUGE, with the flag that
 *   ServerControl_FaintPokemon passes;
 * - then ServerControl_CheckFainted's fainted line and SC_FAINT.
 * CheckFainted puts no gauge command after SC_FAINT. Its ServerControl_ClearMonDependentEffects
 * follows where the Pokémon holds a trap of ours on a Pokémon in place (traps.ts, #195).
 * After a hit to 0 the hit's HP op took the HP already, so the faint starts at the line. The faint
 * of Destiny Bond's user follows its activation, which wrote it (conditions.ts), so it writes none,
 * and so does the faint after a count of 0 of Perish Song since the turn began, as
 * ConditionCuredPerishSong faints the Pokémon with the count.
 * The faint of a multi-hit's target after its hit count says the line and the clear of a
 * trapper: the hit that took its HP put SC_FAINT, and ServerControl_DamageMultiHit puts the line
 * after the count (multi-hit.ts).
 * Throws by name when the game does not hold the Pokémon in place (lane plan D1).
 */
export function faintCommands(scene: FaintScene, event: EventOf<'faint'>): ServerCommand[] {
  const { state, numbers, script } = scene
  const at = script.events.indexOf(event)
  const before = script.events[at - 1]
  if (isDestinyBondTaking(before) && before.who && sameRef(before.who, event.who)) return []
  if (perishedThisTurn(script.events, at, event.who)) return []
  const place = state.placed(event.who, event.line)
  const { monId } = place
  const multi = multiHitAt(script.events, at - 1)
  const clear = faintClear(
    { state, numbers, events: script.events, at },
    { ...place, ref: event.who },
  )
  if (multi && sameRef(multi.count.who, event.who)) return [faintedLine(numbers, monId), ...clear]
  const zero = state.hpOf(event.who) === 0 ? [] : zeroHp(numbers, monId)
  return [...zero, ...checkFainted(numbers, monId), ...clear]
}

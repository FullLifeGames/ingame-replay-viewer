// The turns of the conditions that end by count, as Black 2's client holds them (#202). The client
// keeps Taunt, Encore, a bind, Perish Song, Disable and Heal Block (#226) from SC_OP_SET_CONDITION
// on, and its menu reads them (IsUnselectableMove, CheckForSelectableMove and IsMonTrapped,
// btl_client.c). It counts none down by itself: at each turn's end
// ServerControl_TurnCheckConditions (btl_server_flow.c) says the end lines and then puts one
// SC_OP_CONDITION_TURN_CHECK for all the Pokémon in place, at which
// BattleMon_TickCondition (btl_pokeparam.c) counts each condition up by one and clears it at the
// turns its value holds. So the writer keeps the client's counts beside the battle state, from the
// commands it writes, and sends the check at a turn's end while one of them stands on a Pokémon in
// place (lane plan D1); a battle with none sends none. An end that the log says before the check
// would clear it takes the server's cure first: SC_OP_CURE_MOVE_CONDITION, as for an Encore with no
// PP left. Sleep and confusion stay out of the client's tick. Baton Pass hands two of the counts on
// (Condition_IsPassedByBatonPass): Heal Block's follows here (#226), and Perish Song's stays out,
// as no menu reads it and its count of 0 faints the Pokémon.
// Pure: the numbers come in from build/gen5/bw2.json.
import type { BattleScript, ScriptEvent } from '../../script/events.ts'
import type { EffectNumbers, TurnCheckNumbers } from '../bw2-flow-numbers.ts'
import type { BattleNumbers } from '../bw2-numbers.ts'
import type { ServerCommand } from '../server-cmd.ts'
import type { InPlace } from './battle-state.ts'
import { residualOf } from './blocks.ts'
import { battleConstant, type EffectScene } from './effect-scene.ts'

/** The conditions of ours whose value holds turns that the client counts. */
export type Counted =
  | 'CONDITION_TAUNT'
  | 'CONDITION_ENCORE'
  | 'CONDITION_BIND'
  | 'CONDITION_PERISH_SONG'
  | 'CONDITION_DISABLE'
  | 'CONDITION_HEAL_BLOCK'
const COUNTED: readonly Counted[] = [
  'CONDITION_TAUNT',
  'CONDITION_ENCORE',
  'CONDITION_BIND',
  'CONDITION_PERISH_SONG',
  'CONDITION_DISABLE',
  'CONDITION_HEAL_BLOCK',
]

/** A condition the client counts: the checks left until it clears it, and the mon ID of the
 * Pokémon that its end hangs on, for a bind. */
interface Count {
  readonly left: number
  readonly by: number | undefined
}

/** The client's counts as the writer follows them. */
export interface TurnCounts {
  /** The checks left until the client clears `condition` of the Pokémon `monId`, or undefined
   * where it holds none. */
  left(monId: number, condition: number): number | undefined
  /** Follows the commands that one event writes; `by` is the Pokémon the event comes from. */
  follow(commands: readonly ServerCommand[], by: number | undefined): void
  /** The check at a turn's end over the Pokémon `standing`, which counts each condition on; none
   * where no counted condition stands on one of them. */
  check(standing: readonly Pick<InPlace, 'monId'>[]): ServerCommand[]
  /** Whether the check has run since the turn began. */
  checked(): boolean
  /** Follows the log's next turn, whose check is still to come. */
  turnBegins(): void
}

/** The turns that a condition's `value` holds (Condition_GetTurns). */
export const turnsOf = ({ turns }: Pick<TurnCheckNumbers, 'turns'>, value: number): number =>
  Math.floor(value / turns.step) % turns.values

/** SC_OP_CONDITION_TURN_CHECK over `monIds`: how many Pokémon, the conditions the server walks, and
 * the mon IDs in one word, each free slot at the value the server's array starts with
 * (BtlCalc_PackMonIDs). */
export function turnCheckCommand(
  { walked, emptyMonIds, monIdBits }: Omit<TurnCheckNumbers, 'turns'>,
  monIds: readonly number[],
): ServerCommand {
  const slots = emptyMonIds.map((empty, slot) => monIds[slot] ?? empty)
  const packed = slots.reduce((sum, monId, slot) => sum + monId * 2 ** (slot * monIdBits), 0)
  return { command: 'SC_OP_CONDITION_TURN_CHECK', args: [monIds.length, walked, packed] }
}

/** The numbers the counts take. */
interface CountNumbers {
  readonly effects: Pick<EffectNumbers, 'turnCheck'>
  readonly battle: Pick<BattleNumbers, 'constants'>
}

/** The client's counts at the battle's start: none. */
export function turnCounts(numbers: CountNumbers): TurnCounts {
  const { turnCheck } = numbers.effects
  const counted = new Set(COUNTED.map((name) => numbers.battle.constants[name]))
  /** The counts of each Pokémon, by its mon ID and the condition's number. */
  const held = new Map<number, Map<number, Count>>()
  const of = (monId: number) => held.get(monId) ?? new Map<number, Count>()
  /** The counts of the Pokémon that left last, which Baton Pass may hand on. */
  let leaver: ReadonlyMap<number, Count> = new Map()
  let checked = false

  /** What each command does to the counts, by its name. */
  const effects: Partial<
    Record<string, (args: readonly [number, number, number], by: number | undefined) => void>
  > = {
    SC_OP_SET_CONDITION: ([monId, condition, value], by) => {
      if (!counted.has(condition)) return
      held.set(monId, of(monId).set(condition, { left: turnsOf(turnCheck, value), by }))
    },
    SC_OP_CURE_MOVE_CONDITION: ([monId, condition]) => of(monId).delete(condition),
    SC_OP_CURE_MON_DEPENDENT_CONDITIONS: ([monId, holder]) => {
      const bind = numbers.battle.constants.CONDITION_BIND
      if (bind !== undefined && of(monId).get(bind)?.by === holder) of(monId).delete(bind)
    },
    SC_OP_CLEAR_FOR_SWITCH: ([monId]) => {
      leaver = of(monId)
      held.delete(monId)
    },
    SC_OP_BATON_PASS: ([, monId]) => {
      const healBlock = numbers.battle.constants.CONDITION_HEAL_BLOCK
      const count = healBlock === undefined ? undefined : leaver.get(healBlock)
      if (healBlock !== undefined && count) held.set(monId, of(monId).set(healBlock, count))
    },
    SC_FAINT: ([monId]) => held.delete(monId),
  }
  return {
    left: (monId, condition) => of(monId).get(condition)?.left,
    follow(commands, by) {
      for (const { command, args } of commands) {
        effects[command]?.([args[0] ?? NaN, args[1] ?? NaN, args[2] ?? NaN], by)
      }
    },
    checked: () => checked,
    turnBegins: () => {
      checked = false
    },
    check(standing) {
      checked = true
      const monIds = standing.map(({ monId }) => monId)
      if (!monIds.some((monId) => of(monId).size > 0)) return []
      for (const [condition, count, counts] of monIds.flatMap((monId) =>
        [...of(monId)].map(([condition, count]) => [condition, count, of(monId)] as const),
      )) {
        if (count.left > 1) counts.set(condition, { ...count, left: count.left - 1 })
        else counts.delete(condition)
      }
      return [turnCheckCommand(turnCheck, monIds)]
    },
  }
}

/** The cure the server puts before the line of an end that the turn's check would not make: none
 * where the client holds no count of `name`, or where the end stands at the turn's end and the
 * check there, still to come, clears the count. A side's or a field's end that the log writes
 * first takes the check before it (`turnEnds`), and a count left then takes the cure. */
export function cureBeforeEnd(
  { counts, numbers, residual, events, at }: EffectScene,
  monId: number,
  name: Counted,
): ServerCommand[] {
  const condition = battleConstant({ numbers }, name)
  const left = counts.left(monId, condition)
  const atTurnsEnd = residual(events[at]?.line ?? NaN)
  if (left === undefined || (atTurnsEnd && left === 1 && !counts.checked())) return []
  return [{ command: 'SC_OP_CURE_MOVE_CONDITION', args: [monId, condition] }]
}

/** Whether `event` is the end of a side's or a field's condition. */
export const endsSideOrField = ({ kind }: ScriptEvent): boolean =>
  kind === 'sideEnd' || kind === 'fieldEnd'

/** The events before which each turn's check stands: the first end of a side's or a field's
 * condition at the turn's end, which ServerControl_TurnCheck runs after the conditions (#225).
 * With none, the first send-in after the turn's `|upkeep|` line, as a side whose Pokémon fainted
 * there sends the next one in before the next turn, else the next turn's own line. A build of a
 * live battle holds each at the same place as the builds after it: the log only grows (#177). */
export function turnEnds({
  events,
  dropped,
}: Pick<BattleScript, 'events' | 'dropped'>): ReadonlySet<ScriptEvent> {
  const upkeeps = dropped.flatMap(({ line, reason }) => (reason === 'upkeep' ? [line] : []))
  const residual = residualOf(dropped)
  const ends = new Set<ScriptEvent>()
  /** The line of the turn that has not ended yet. */
  let turn: number | undefined
  const isOver = (event: ScriptEvent, from: number) => {
    const { kind, line } = event
    if (endsSideOrField(event)) return residual(line)
    return kind === 'turn' || (kind === 'switchIn' && upkeeps.some((at) => from < at && at < line))
  }
  for (const event of events) {
    if (turn !== undefined && isOver(event, turn)) {
      ends.add(event)
      turn = undefined
    }
    if (event.kind === 'turn') turn = event.line
  }
  return ends
}

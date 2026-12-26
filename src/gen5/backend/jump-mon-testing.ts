// A Pokémon of the model client (jump-client-testing.ts, #223): what it keeps, and what the
// functions of pokebw2's src/battle/btl_pokeparam.c do to it.
import { battleConstant } from './effect-scene.ts'
import type { ReplayNumbers } from './replay.ts'
import { turnsOf } from './turn-check.ts'

/** A condition's raw value and how often the turn check counted it. */
interface Held {
  readonly value: number
  readonly count: number
}

/** A Pokémon of the clients' poke container. */
export interface ModelMon {
  readonly id: number
  hp: number
  readonly maxHp: number
  item: number
  consumed: number
  readonly ownAbility: number
  ability: number
  substitute: number
  stages: Record<number, number>
  conditions: Record<number, Held>
  flags: number[]
  /** Each move as the Pokémon knows it and as it stands now. */
  moves: { own: number; now: number }[]
  /** What SC_OP_UPDATE_USED_MOVE wrote last. */
  used: readonly number[]
  /** The turn it came in, or none for a Pokémon that has not. */
  appeared: number | undefined
  /** The mon ID whose looks Illusion gives it. */
  disguise: number | undefined
  /** Whether it turned into another one since it came in (`core.transformed`). */
  transformed: boolean
}

const MAJOR = ['SLEEP', 'PARALYSIS', 'FREEZE', 'BURN', 'POISON'].map((one) => `CONDITION_${one}`)
/** The conditions of ours that Condition_IsPassedByBatonPass passes on. */
const PASSED = ['CONFUSION', 'HEAL_BLOCK', 'LEECH_SEED', 'PERISH_SONG', 'MEAN_LOOK'].map(
  (one) => `CONDITION_${one}`,
)
/** A stage starts at 6 of 0 to 12 (InitStatStages, BattleMon_RaiseStatStage). */
const STAGE = { start: 6, most: 12 }

export class MonRules {
  private readonly numbers: ReplayNumbers

  constructor(numbers: ReplayNumbers) {
    this.numbers = numbers
  }

  private readonly constant = (name: string) => battleConstant({ numbers: this.numbers }, name)

  /** The major conditions that `mon` holds. */
  major(mon: ModelMon): number[] {
    return MAJOR.map((name) => this.constant(name)).filter(
      (one) => mon.conditions[one] !== undefined,
    )
  }

  /** SetMoveCondition: a major condition takes the place of another. */
  setCondition(mon: ModelMon, condition: number, value: number): void {
    if (MAJOR.some((name) => this.constant(name) === condition)) this.cureMajor(mon)
    mon.conditions[condition] = { value, count: 0 }
  }

  /** What Clear_ForSwitch and Clear_ForFainted share. */
  clear(mon: ModelMon): void {
    mon.moves = mon.moves.map(({ own }) => ({ own, now: own }))
    mon.used = []
    mon.disguise = undefined
    mon.ability = mon.ownAbility
    mon.transformed = false
  }

  /** TransformSet: everything but the core, the doll and the moves' true ones comes from
   * `target`. It resets the turn the Pokémon came in too, which the next send-in sets again; that
   * stays out here. */
  turnInto(mon: ModelMon, target: ModelMon): void {
    if (mon.transformed || target.transformed || target.substitute > 0) return
    mon.transformed = true
    mon.ability = target.ability
    mon.stages = { ...target.stages }
    mon.flags = []
    mon.used = []
    mon.moves = mon.moves.map(({ own }, slot) => ({ own, now: target.moves[slot]?.now ?? 0 }))
  }

  /** ResetSpActPriority, ClearMoveStatusWork over the volatile conditions and InitStatStages. */
  calm(mon: ModelMon): void {
    mon.substitute = 0
    mon.stages = {}
    mon.flags = []
    const kept = this.major(mon).map((one) => [
      one,
      { value: mon.conditions[one]?.value, count: 0 },
    ])
    mon.conditions = Object.fromEntries(kept) as ModelMon['conditions']
  }

  /** BattleMon_RaiseStatStage and BattleMon_LowerStatStage by a command's arguments. */
  raise({ stages }: ModelMon, [, stat = NaN, by = 0]: readonly number[], sign: 1 | -1): void {
    const now = (stages[stat] ?? STAGE.start) + sign * by
    stages[stat] = Math.min(STAGE.most, Math.max(0, now))
  }

  cureMajor(mon: ModelMon): void {
    for (const one of this.major(mon)) Reflect.deleteProperty(mon.conditions, one)
  }

  /** BattleMon_TickCondition for one Pokémon: a major condition never runs out here. */
  tick(mon: ModelMon): void {
    const still = [this.constant('CONDITION_SLEEP'), this.constant('CONDITION_CONFUSION')]
    const lasting = new Set(this.major(mon))
    for (const [key, { value, count }] of Object.entries(mon.conditions)) {
      const condition = Number(key)
      if (still.includes(condition)) continue
      const turns = lasting.has(condition) ? 0 : turnsOf(this.numbers.effects.turnCheck, value)
      if (turns > 0 && count + 1 >= turns) Reflect.deleteProperty(mon.conditions, key)
      else mon.conditions[condition] = { value, count: count + 1 }
    }
  }

  passOn(from: ModelMon, to: ModelMon): void {
    to.stages = { ...from.stages }
    to.substitute = from.substitute
    for (const one of PASSED.map((name) => this.constant(name))) {
      const held = from.conditions[one]
      if (held) to.conditions[one] = held
    }
    this.calm(from)
  }
}

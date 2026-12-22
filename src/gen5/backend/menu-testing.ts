// Black 2's own menu for the specs of the moves it bars (#226): what the client keeps of our
// commands and nothing else, read as IsUnselectableMove, CheckForSelectableMove and CheckImprison
// (pokebw2's src/battle/btl_client.c and btl_field.c) read it. The client's functions behind the
// commands stand in btl_pokeparam.c and btl_field.c.
import type { Side } from '../../script/types.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { battleConstant } from './effect-scene.ts'
import type { LiveStart } from './live-replay.ts'
import { gen5, gen5Move, nameOfNumber } from './names.ts'
import type { ReplayNumbers } from './replay.ts'
import { clientOf, monIdOf } from './slots.ts'
import { turnsOf } from './turn-check.ts'

/** What the menu bars a move by. */
export type Bar = 'Encore' | 'Taunt' | 'Torment' | 'Disable' | 'Heal Block' | 'Imprison' | 'Gravity'

/** A condition the client holds: its raw value and the checks that counted it on. */
interface Held {
  readonly value: number
  readonly count: number
}

const STRUGGLE = gen5Move('Struggle')

const moveOf = (move: number) => gen5.moves.get(nameOfNumber('move', move) ?? '')

export class MenuModel {
  /** Each Pokémon's moves by mon ID, a slot each. */
  readonly moves = new Map<number, (number | undefined)[]>()
  private readonly numbers: ReplayNumbers
  /** Each client's party, by mon ID in the client's order. */
  private readonly parties = new Map<number, number[]>()
  private readonly conditions = new Map<number, Map<number, Held>>()
  private readonly lastSelected = new Map<number, number>()
  /** The Pokémon whose conditions stay as they leave (Baton Pass). */
  private readonly passing = new Set<number>()
  private readonly field = new Set<number>()
  /** The users that Imprison's field effect hangs on. */
  private sealers: number[] = []

  constructor(numbers: ReplayNumbers, { teams }: Pick<LiveStart, 'teams'>) {
    this.numbers = numbers
    for (const side of ['near', 'far'] as const) {
      const client = clientOf(numbers.battle.single, side)
      const ids = teams.parties[side].map((_, slot) => monIdOf(numbers.battle.monIds, client, slot))
      this.parties.set(client, ids)
      teams.parties[side].forEach(({ moves }, slot) => {
        this.moves.set(
          ids[slot] ?? NaN,
          moves.map((name) => gen5Move(name)),
        )
      })
    }
  }

  /** The mon ID at `side`'s place `place`. */
  front(side: Side, place: number): number {
    return this.parties.get(clientOf(this.numbers.battle.single, side))?.[place] ?? NaN
  }

  private readonly effects: Partial<Record<string, (args: readonly number[]) => void>> = {
    SC_OP_SET_CONDITION: ([monId = NaN, condition = NaN, value = NaN]) => {
      this.held(monId).set(condition, { value, count: 0 })
    },
    SC_OP_CURE_MOVE_CONDITION: ([monId = NaN, condition = NaN]) => {
      this.held(monId).delete(condition)
    },
    SC_OP_CONDITION_TURN_CHECK: ([count = 0, , packed = 0]) => {
      this.check(count, packed)
    },
    SC_OP_SET_CONDITION_FLAG: ([monId = NaN, flag]) => {
      if (flag === this.numbers.flow.batonPassFlag) this.passing.add(monId)
    },
    SC_OP_CLEAR_FOR_SWITCH: ([monId = NaN]) => {
      this.lastSelected.delete(monId)
      if (!this.passing.delete(monId)) this.conditions.delete(monId)
    },
    SC_FAINT: ([monId = NaN]) => {
      this.lastSelected.delete(monId)
      this.conditions.delete(monId)
    },
    SC_OP_BATON_PASS: ([from = NaN, to = NaN]) => {
      const healBlock = this.constant('CONDITION_HEAL_BLOCK')
      const passed = this.held(from).get(healBlock)
      if (passed !== undefined) this.held(to).set(healBlock, passed)
      this.conditions.delete(from)
    },
    SC_OP_SEND_IN: ([client = NaN, index = NaN, slot = NaN]) => {
      const party = this.parties.get(client) ?? []
      const [out, back] = [party[index], party[slot]]
      if (out === undefined || back === undefined) throw new Error('no such party slot')
      party[index] = back
      party[slot] = out
      this.lastSelected.delete(back)
      this.conditions.delete(back)
    },
    // The two positions of a double's client hold its two front Pokémon, so a swap trades them.
    SC_SWAP_POS: ([client = NaN]) => {
      const party = this.parties.get(client) ?? []
      const [left = NaN, right = NaN] = party
      party.splice(0, 2, right, left)
    },
    SC_OP_UPDATE_USED_MOVE: ([monId = NaN, , , , , selected = NaN]) => {
      this.lastSelected.set(monId, selected)
    },
    SC_OP_UPDATE_MOVE: ([monId = NaN, slot = NaN, , , move]) => {
      const held = this.moves.get(monId) ?? []
      held[slot] = move
      this.moves.set(monId, held)
    },
    SC_OP_ADD_FIELD_EFFECT: ([effect = NaN, value = NaN]) => {
      const { imprison } = this.numbers.effects.moveConditions
      if (this.field.has(effect)) return
      this.field.add(effect)
      if (effect === imprison.effect) this.sealers = [(value - imprison.base) / imprison.perMon]
    },
    SC_OP_ADD_FIELD_EFFECT_DEPEND_MON: ([effect = NaN, monId = NaN]) => {
      if (this.field.has(effect) && !this.sealers.includes(monId)) this.sealers.push(monId)
    },
    SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON: ([monId]) => {
      this.sealers = this.sealers.filter((one) => one !== monId)
      if (this.sealers.length > 0) return
      this.field.delete(this.numbers.effects.moveConditions.imprison.effect)
    },
    SC_OP_REMOVE_FIELD_EFFECT: ([effect = NaN]) => {
      this.field.delete(effect)
    },
  }

  /** Takes the commands of blocks in their order. */
  follow(blocks: readonly { readonly commands: readonly ServerCommand[] }[]): void {
    for (const { command, args } of blocks.flatMap(({ commands }) => commands)) {
      this.effects[command]?.(args)
    }
  }

  private constant(name: string): number {
    return battleConstant({ numbers: this.numbers }, name)
  }

  private held(monId: number): Map<number, Held> {
    const held = this.conditions.get(monId) ?? new Map<number, Held>()
    this.conditions.set(monId, held)
    return held
  }

  /** BattleMon_TickCondition for each Pokémon of `packed`: one with turns ends as they run out. */
  private check(count: number, packed: number): void {
    const { turnCheck } = this.numbers.effects
    const size = 2 ** turnCheck.monIdBits
    for (let slot = 0; slot < count; slot += 1) {
      const held = this.held(Math.floor(packed / size ** slot) % size)
      for (const [condition, { value, count: old }] of [...held]) {
        if (condition === this.constant('CONDITION_TORMENT')) continue
        if (old + 1 >= turnsOf(turnCheck, value)) held.delete(condition)
        else held.set(condition, { value, count: old + 1 })
      }
    }
  }

  /** The move that the value of an Encore or a Disable of `monId` holds. */
  private moveIn(monId: number, name: 'encore' | 'disable'): number | undefined {
    const held = this.held(monId).get(
      this.constant(name === 'encore' ? 'CONDITION_ENCORE' : 'CONDITION_DISABLE'),
    )
    if (held === undefined) return undefined
    const { base, acted, perMove } = this.numbers.effects.moveConditions[name]
    const rests = [held.value - base, held.value - base - acted]
    return rests.map((rest) => rest / perMove).find(Number.isInteger)
  }

  /** Whether a foe that seals knows `move` in the client. */
  private isSealed(move: number): boolean {
    const far = this.parties.get(clientOf(this.numbers.battle.single, 'far')) ?? []
    return this.sealers.some((one) => far.includes(one) && this.moves.get(one)?.includes(move))
  }

  /** The bar that IsUnselectableMove finds on `move` of the Pokémon `monId`. */
  barOf(monId: number, move: number): Bar | undefined {
    if (move === STRUGGLE) return undefined
    const has = (name: string) => this.held(monId).has(this.constant(name))
    const encored = this.moveIn(monId, 'encore')
    const { gravity } = this.numbers.effects.fieldEffects
    const { flags = {}, category } = moveOf(move) ?? {}
    const bars: readonly (readonly [Bar, boolean])[] = [
      ['Encore', encored !== undefined && encored !== move],
      ['Taunt', has('CONDITION_TAUNT') && category === 'Status'],
      ['Torment', has('CONDITION_TORMENT') && this.lastSelected.get(monId) === move],
      ['Disable', this.moveIn(monId, 'disable') === move],
      ['Heal Block', has('CONDITION_HEAL_BLOCK') && flags.heal === 1],
      ['Imprison', this.isSealed(move)],
      ['Gravity', this.field.has(gravity.effect) && flags.gravity === 1],
    ]
    return bars.find(([, is]) => is)?.[0]
  }

  /** The bar on each move of the player's Pokémon at `place`, by the move's number. */
  barsAt(place: number): Map<number, Bar | undefined> {
    const monId = this.front('near', place)
    const moves = (this.moves.get(monId) ?? []).filter((move) => move !== undefined)
    return new Map(moves.map((move) => [move, this.barOf(monId, move)]))
  }
}

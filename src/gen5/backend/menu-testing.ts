// Black 2's own menu for the specs of the moves it bars (#226): what the client keeps of our
// commands and of the moves the page writes (#241), read as IsUnselectableMove,
// CheckForSelectableMove and CheckImprison (pokebw2's src/battle/btl_client.c and btl_field.c) read
// it. The client's functions behind the commands stand in btl_pokeparam.c and btl_field.c, and a
// Pokémon's move slots in menu-slots-testing.ts.
import type { Side } from '../../script/types.ts'
import type { CopiedMoves } from '../live-moves.ts'
import type { ServerCommand } from '../server-cmd.ts'
import { battleConstant } from './effect-scene.ts'
import type { LiveStart } from './live-replay.ts'
import { gen5, gen5Move, nameOfNumber } from './names.ts'
import { copiedSlots, type MenuMove, type MoveSlot } from './menu-slots-testing.ts'
import { maxPp } from './party-mon.ts'
import type { ReplayNumbers } from './replay.ts'
import { clientOf, monIdOf } from './slots.ts'
import { turnsOf } from './turn-check.ts'

/** What the menu bars a move by. */
export type Bar =
  'Choice' | 'Encore' | 'Taunt' | 'Torment' | 'Disable' | 'Heal Block' | 'Imprison' | 'Gravity'

/** A condition the client holds: its raw value and the checks that counted it on. */
interface Held {
  readonly value: number
  readonly count: number
}

const STRUGGLE = gen5Move('Struggle')

/** Showdown gives each move as many PP Ups as it takes. */
const PP_UPS = 3

const moveOf = (move: number) => gen5.moves.get(nameOfNumber('move', move) ?? '')

export class MenuModel {
  /** Each Pokémon's move slots by mon ID, and how many its menu shows. */
  private readonly slots = new Map<number, MoveSlot[]>()
  private readonly counts = new Map<number, number>()
  private readonly numbers: ReplayNumbers
  /** Each client's party, by mon ID in the client's order. */
  private readonly parties = new Map<number, number[]>()
  private readonly conditions = new Map<number, Map<number, Held>>()
  private readonly lastSelected = new Map<number, number>()
  /** The Pokémon that turned into another one since they came in. */
  private readonly transformed = new Set<number>()
  /** The Pokémon whose conditions stay as they leave (Baton Pass). */
  private readonly passing = new Set<number>()
  private readonly field = new Set<number>()
  /** The users that Imprison's field effect hangs on. */
  private sealers: number[] = []

  /** `places` is how many Pokémon each side has in front. */
  constructor(numbers: ReplayNumbers, { teams }: Pick<LiveStart, 'teams'>, places = 1) {
    this.numbers = numbers
    for (const side of ['near', 'far'] as const) {
      const client = clientOf(numbers.battle.single, side)
      const ids = teams.parties[side].map((_, slot) => monIdOf(numbers.battle.monIds, client, slot))
      this.parties.set(client, ids)
      teams.parties[side].forEach(({ moves, own }, slot) => {
        const held = moves.map((name, i): MoveSlot => {
          const most = maxPp(name, own?.ppUps[i] ?? PP_UPS)
          const truth = { move: gen5Move(name), pp: most, maxPp: most }
          return { truth, surface: truth, linked: true }
        })
        this.slots.set(ids[slot] ?? NaN, held)
        this.counts.set(ids[slot] ?? NaN, held.length)
      })
    }
    for (let place = 0; place < places; place += 1) {
      if (teams.parties.near[place]?.ability === 'Imposter')
        this.imposter(place, places - 1 - place)
    }
  }

  /** The Imposter of a leading Pokémon, which the game's own entry plays before the page holds the
   * server: the moves of the foe at `facing` as the party holds them, in the surface alone. */
  private imposter(place: number, facing: number): void {
    this.transform(this.front('near', place), this.front('far', facing))
  }

  /** TransformSet: the target's moves in the surface alone, and its count. It does nothing where
   * one of the two has transformed. */
  private transform(monId: number, into: number): void {
    if (this.transformed.has(monId) || this.transformed.has(into)) return
    this.transformed.add(monId)
    this.slots.set(monId, copiedSlots(this.slots.get(monId) ?? [], this.slots.get(into) ?? []))
    this.counts.set(monId, this.counts.get(into) ?? 0)
    this.lastSelected.delete(monId)
  }

  /** The moves that the Pokémon at `place` owns, which its party shows once it left. */
  ownAt(place: number): MenuMove[] {
    return this.ownOf(this.front('near', place))
  }

  /** The moves that the Pokémon `monId` owns. */
  ownOf(monId: number): MenuMove[] {
    const held = this.slots.get(monId) ?? []
    return held.map(({ truth }) => truth).filter(({ move }) => move !== 0)
  }

  /** Whether the Pokémon `monId` turned into another one since it came in. */
  hasTransformed(monId: number): boolean {
    return this.transformed.has(monId)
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
      this.clearSurface(monId)
      this.lastSelected.delete(monId)
      if (!this.passing.delete(monId)) this.conditions.delete(monId)
    },
    SC_TRANSFORM: ([monId = NaN, into = NaN]) => {
      this.transform(monId, into)
    },
    SC_FAINT: ([monId = NaN]) => {
      this.clearSurface(monId)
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
    // The page sends it for a foe alone, for good, so the slot's true move changes too. The count
    // stays as it is.
    SC_OP_UPDATE_MOVE: ([monId = NaN, slot = NaN, , , move = 0]) => {
      const truth = { move, pp: 0, maxPp: 0 }
      const held = this.slots.get(monId) ?? []
      held[slot] = { truth, surface: truth, linked: true }
      this.slots.set(monId, held)
    },
    SC_OP_SUBTRACT_PP: ([monId = NaN, slot = NaN, pp = NaN]) => {
      this.changePp(monId, slot, -pp)
    },
    SC_OP_ADD_PP: ([monId = NaN, slot = NaN, pp = NaN]) => {
      this.changePp(monId, slot, pp)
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

  /** Takes the moves that the page writes into the battle's Pokémon (../live-moves.ts). */
  write(copies: readonly CopiedMoves[]): void {
    const empty = { move: 0, pp: 0, maxPp: 0 }
    for (const { monId, slots, count, all } of copies) {
      const held = this.slots.get(monId) ?? []
      for (const { slot, move, pp, maxPp, own } of slots) {
        const truth = held[slot]?.truth ?? { move: 0, pp: 0, maxPp: 0 }
        held[slot] = { truth, surface: { move, pp, maxPp }, linked: own === true }
      }
      for (const slot of all ? held.slice(count) : []) Object.assign(slot, { surface: empty })
      this.slots.set(monId, held)
      this.counts.set(monId, count)
    }
  }

  /** ClearFormChange and MoveWork_ClearSurface: the true moves again, counted anew. */
  private clearSurface(monId: number): void {
    this.transformed.delete(monId)
    const held = this.slots.get(monId) ?? []
    for (const slot of held) Object.assign(slot, { surface: slot.truth, linked: true })
    this.counts.set(monId, held.filter(({ truth }) => truth.move !== 0).length)
  }

  /** BattleMon_ConsumeMovePP and its counterpart: the PP in use within 0 and the most, and the true
   * move's with them while the slot is linked. */
  private changePp(monId: number, slot: number, by: number): void {
    const held = this.slots.get(monId)?.[slot]
    if (held === undefined) throw new Error('PP for a slot with no move')
    const { pp, maxPp } = held.surface
    held.surface = { ...held.surface, pp: Math.min(maxPp, Math.max(0, pp + by)) }
    if (held.linked) held.truth = { ...held.truth, pp: held.surface.pp }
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
        if (this.lasts(condition)) continue
        if (old + 1 >= turnsOf(turnCheck, value)) held.delete(condition)
        else held.set(condition, { value, count: old + 1 })
      }
    }
  }

  /** Whether `condition` holds no turns: Torment and the Choice lock. */
  private lasts(condition: number): boolean {
    const lasting = ['CONDITION_TORMENT', 'CONDITION_CHOICE_LOCK']
    return lasting.some((name) => this.constant(name) === condition)
  }

  /** Whether the Choice lock of `monId` holds another move than `move`: it bars nothing once the
   * locked move is not among those in use. The model keeps no items, so the game's other check,
   * an item that works, stays out. */
  private isLocked(monId: number, move: number): boolean {
    const held = this.held(monId).get(this.constant('CONDITION_CHOICE_LOCK'))
    if (held === undefined) return false
    const { base, perMove } = this.numbers.effects.moveConditions.choiceLock
    const locked = (held.value - base) / perMove
    const inUse = this.slots.get(monId)?.slice(0, this.counts.get(monId))
    return locked !== move && inUse?.some(({ surface }) => surface.move === locked) === true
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
    return this.sealers.some(
      (one) =>
        far.includes(one) && this.slots.get(one)?.some(({ surface }) => surface.move === move),
    )
  }

  /** The bar that IsUnselectableMove finds on `move` of the Pokémon `monId`. */
  barOf(monId: number, move: number): Bar | undefined {
    if (move === STRUGGLE) return undefined
    const has = (name: string) => this.held(monId).has(this.constant(name))
    const encored = this.moveIn(monId, 'encore')
    const { gravity } = this.numbers.effects.fieldEffects
    const { flags = {}, category } = moveOf(move) ?? {}
    const bars: readonly (readonly [Bar, boolean])[] = [
      ['Choice', this.isLocked(monId, move)],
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

  /** The moves that the menu of the player's Pokémon at `place` shows, with their PP. */
  menuAt(place: number): MenuMove[] {
    const monId = this.front('near', place)
    const held = this.slots.get(monId) ?? []
    return held.slice(0, this.counts.get(monId)).map(({ surface }) => surface)
  }

  /** The bar on each move of the player's Pokémon at `place`, by the move's number. */
  barsAt(place: number): Map<number, Bar | undefined> {
    const monId = this.front('near', place)
    return new Map(this.menuAt(place).map(({ move }) => [move, this.barOf(monId, move)]))
  }
}

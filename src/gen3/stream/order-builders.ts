// The instructions and refusals that the order cases of order-testing.ts are made of.
import type { ANIM, BattlerPosition } from './format'
import type { Instruction } from './instructions'

export interface OrderCase {
  /** The name of its TEST in replay_refuse_order.c, after "Replay: order: ". */
  readonly name: string
  /** The instructions before END. */
  readonly instructions: readonly Instruction[]
  /** Whether the stream is a double's, as `ReplayStream_Double` makes the TEST's. */
  readonly double?: true
  /** The message of the refusal; a case without one passes. */
  readonly refused?: RegExp
}

export function anim(side: BattlerPosition, name: keyof typeof ANIM): Instruction {
  return { op: 'anim', side, anim: name }
}

/** The END that closes an order case. */
export const END: Instruction = { op: 'end', outcome: 'tie' }
export const intro: Instruction = { op: 'intro' }
export const sendOut = (side: BattlerPosition, slot = 0): Instruction => ({
  op: 'sendOut',
  side,
  slot,
  hp: 100,
  status: 'none',
})
export const switchIn = (side: BattlerPosition): Instruction => ({
  op: 'switchIn',
  side,
  slot: 1,
  hp: 100,
  status: 'none',
})
export const move = (user: BattlerPosition, target: BattlerPosition): Instruction => ({
  op: 'move',
  user,
  target,
  move: 1,
  animTurn: 0,
})
export const faint = (side: BattlerPosition): Instruction => ({ op: 'faint', side })
export const hit = (side: BattlerPosition): Instruction => ({
  op: 'hit',
  side,
  effectiveness: 'normal',
})
export const hp = (side: BattlerPosition): Instruction => ({ op: 'hp', side, hp: 50 })
export const maxHp = (side: BattlerPosition): Instruction => ({
  op: 'maxHp',
  side,
  slot: 1,
  maxHp: 582,
  hp: 400,
})
export const together = (count: number): Instruction => ({ op: 'together', count })
export const formChange = (
  side: BattlerPosition,
  look: 'change' | 'none' = 'change',
): Instruction => ({ op: 'formChange', side, species: 1051, look, lasting: false })
export const showMon = (side: BattlerPosition): Instruction => ({ op: 'showMon', side })
export const illusionOff = (side: BattlerPosition): Instruction => ({
  op: 'illusionOff',
  side,
  slot: 0,
})
export const tera = (side: BattlerPosition): Instruction => ({ op: 'tera', side, teraType: 19 })
export const megaEvolve = (side: BattlerPosition): Instruction => ({
  op: 'megaEvolve',
  side,
  species: 906,
})
export const zPower = (side: BattlerPosition): Instruction => ({ op: 'zPower', side })
export const dynamax = (side: BattlerPosition): Instruction => ({ op: 'dynamax', side })
export const dynamaxEnd = (side: BattlerPosition): Instruction => ({ op: 'dynamaxEnd', side })
export const printWait: Instruction = { op: 'printWait', wait: 'none' }
export const partEnd: Instruction = { op: 'partEnd' }

/** The refusal of the stream's instruction `at`, counted from 1, by its op's name in C. */
export const refusal = (at: number, op: string, why: string) =>
  new RegExp(`^the stream's instruction ${String(at)}, ${op}, ${why}$`)

/** The refusal of an op for the position it names, in words such as "near left". */
export const named = (at: number, op: string, position: string, why: string) =>
  refusal(at, op, `names the ${position} position, ${why}`)
export const noneOut = (at: number, op: string, position: string) =>
  named(at, op, position, 'where no Pokémon is out')

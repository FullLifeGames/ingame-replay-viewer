// The HP changes of a stream, each with the max HP of the mon at its position by the ROM's rules:
// the team table's, until a MAX_HP writes another (#218). A party slot that two mons share gets the
// maximum of the one that changes its HP or has its box redrawn, and of the one that stays on it
// (#240). The shot tool loads in plain Node, which cannot read the jump's modules
// (src/gen3/jump/effects.ts) or the lookup of a move, so the rule stands here for the maximum alone;
// rom-shot-hp.test.ts holds the two together.
import { sideOf } from '../src/gen3/stream/format.ts'
import type { OpOf } from '../src/gen3/jump/battle-state.ts'
import type { BattlerPosition, Op } from '../src/gen3/stream/format.ts'
import type { Stream } from '../src/gen3/stream/instructions.ts'
import moves from '../src/gen3/tables/moves.json' with { type: 'json' }

import type { HpChange } from './rom-shot-places.ts'

const ALLY_SWITCH = moves.MOVE_ALLY_SWITCH[0]

const PARTNER: Readonly<Record<BattlerPosition, BattlerPosition>> = {
  near: 'nearRight',
  nearRight: 'near',
  far: 'farRight',
  farRight: 'far',
}

interface Mon {
  slot: number
  maxHp: number
  hp: number
  /** It has fainted or been withdrawn. */
  left?: 'faint' | 'withdraw'
}

interface Maxima {
  /** The party slots' max HP. */
  parties: Readonly<Record<'near' | 'far', number[]>>
  mons: Partial<Record<BattlerPosition, Mon>>
}

const startOf = ({ parties }: Stream): Maxima => {
  const party = (side: 'near' | 'far') => parties[side].map((mon) => mon?.maxHp ?? 0)
  return { parties: { near: party('near'), far: party('far') }, mons: {} }
}

/** The mon's slot gets its maximum: an HP and a redraw of the healthbox write it. */
function give({ parties, mons }: Maxima, side: BattlerPosition): void {
  const mon = mons[side]
  if (mon !== undefined) parties[sideOf(side)][mon.slot] = mon.maxHp
}

/** A slot that `side` shared is the partner's from then on, while that one is out with HP left. */
function giveToPartner(maxima: Maxima, side: BattlerPosition, slot: number): void {
  const partner = maxima.mons[PARTNER[side]]
  if (partner?.slot === slot && partner.left === undefined && partner.hp > 0)
    give(maxima, PARTNER[side])
}

function enter(
  { parties, mons }: Maxima,
  { side, slot, hp }: { side: BattlerPosition; slot: number; hp: number },
): void {
  const maxHp = parties[sideOf(side)][slot] ?? 0
  mons[side] = { slot, maxHp, hp: Math.min(hp, maxHp) }
}

/** A redraw of the healthbox. */
function redraw(maxima: Maxima, { side }: { side: BattlerPosition }): void {
  give(maxima, side)
}

/** The Zoroark takes the position with the disguise's HP, and leaves its old slot. */
function illusionOff(
  maxima: Maxima,
  { side, slot }: { side: BattlerPosition; slot: number },
): void {
  const old = maxima.mons[side]
  if (old === undefined) return
  enter(maxima, { side, slot, hp: old.hp })
  giveToPartner(maxima, side, old.slot)
  give(maxima, side)
}

function leave(maxima: Maxima, side: BattlerPosition, fainted: boolean): void {
  const mon = maxima.mons[side]
  if (mon === undefined) return
  mon.left = fainted ? 'faint' : 'withdraw'
  if (fainted) mon.hp = 0
  giveToPartner(maxima, side, mon.slot)
}

/** The allies change places; a slot both are on gets the maximum of the one now at the left. */
function allySwitch(maxima: Maxima, user: BattlerPosition): void {
  const { mons } = maxima
  const [one, two] = [mons[user], mons[PARTNER[user]]]
  if (one === undefined || two === undefined) return
  mons[user] = two
  mons[PARTNER[user]] = one
  if (one.slot === two.slot) give(maxima, sideOf(user))
}

function setMaxHp({ parties, mons }: Maxima, { side, slot, maxHp, hp }: OpOf<'maxHp'>): void {
  parties[sideOf(side)][slot] = maxHp
  const mon = mons[side]
  // After a faint the position keeps its numbers (setMaxHp of the jump).
  if (mon?.slot === slot && mon.left !== 'faint')
    Object.assign(mon, { maxHp, hp: Math.min(hp, maxHp) })
}

function setHp(maxima: Maxima, side: BattlerPosition, hp: number): void {
  const mon = maxima.mons[side]
  if (mon !== undefined) mon.hp = Math.min(hp, mon.maxHp)
  give(maxima, side)
}

type Rule<K extends Op> = (maxima: Maxima, instruction: OpOf<K>) => void

/** The ops that change the mon of a position or a slot's maximum. */
const RULES: { readonly [K in Op]?: Rule<K> } = {
  sendOut: enter,
  switchIn: enter,
  illusionOff,
  faint: (maxima, { side }) => {
    leave(maxima, side, true)
  },
  withdraw: (maxima, { side }) => {
    leave(maxima, side, false)
  },
  maxHp: setMaxHp,
  hp: (maxima, { side, hp }) => {
    setHp(maxima, side, hp)
  },
  tera: redraw,
  dynamax: redraw,
  dynamaxEnd: redraw,
  megaEvolve: redraw,
  formChange: (maxima, { side, look }) => {
    if (look !== 'none') give(maxima, side)
  },
  move: (maxima, { move, user }) => {
    if (move === ALLY_SWITCH) allySwitch(maxima, user)
  },
}

function follow<K extends Op>(maxima: Maxima, instruction: OpOf<K>): void {
  const rule: Rule<K> | undefined = RULES[instruction.op]
  rule?.(maxima, instruction)
}

/** Each HP change; one at a position no mon has come to is left out. */
export function hpChanges(stream: Stream): HpChange[] {
  const maxima = startOf(stream)
  return stream.instructions.flatMap((instruction, at) => {
    follow(maxima, instruction)
    if (instruction.op !== 'hp') return []
    const { side: position, hp } = instruction
    const mon = maxima.mons[position]
    return mon === undefined ? [] : [{ at, position, hp, maxHp: mon.maxHp }]
  })
}

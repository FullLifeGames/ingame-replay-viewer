// What each member of the player's party has spent of its moves' PP, counted from the battle log
// (#271). Showdown's request shows PP for the Pokémon in place alone, and none for a locked move.
// @pkmn/client counts them as the log goes, with a called move, Leppa Berry and Spite; Pressure it
// misses from Gen 4 on, so that rule is ours.
// It gives the log's entries anew here and there, so its final move lists are not the count: the
// change that each line makes is, summed by member and move. The log is one that names each member
// (true-log.ts).
import type { Battle } from '@pkmn/client'
import { Dex, type GenerationNum } from '@pkmn/dex'

import { newBattle, teamIndexOf } from '../script/client.ts'
import { type LogLine, readLines } from '../script/lines.ts'
import type { Player } from '../script/types.ts'

type Move = ReturnType<typeof Dex.moves.get>

/** The most PP a move takes: with three PP Ups, which Showdown gives each move that takes them. */
export const mostPp = ({ pp, noPPBoosts }: Pick<Move, 'pp' | 'noPPBoosts'>): number =>
  noPPBoosts === true ? pp : Math.floor((pp * 8) / 5)

/** The PP spent by now of each of `moves`, the move list of the team member `member`. */
export interface SpentPp {
  (member: number, moves: readonly string[]): readonly number[]
  /** The same of the moves that `member` copied by Transform, and undefined for one that is no copy
   * now. */
  readonly copied?: (member: number, moves: readonly string[]) => readonly number[] | undefined
}

/** By team index, what each move has spent, by the move's ID. */
type Totals = Map<number, Map<string, number>>

/** What the members spent of their own moves, and the copies among them of the copied ones. */
interface Spent {
  readonly own: Totals
  readonly copied: Totals
}

/** The lines that give PP back: the client stops its count at none spent, so they start from a
 * count that no line can bring there. */
const RESTORES: ReadonlySet<string> = new Set(['|-activate|', '|-heal|'])
const HIGH = 100

/** The lines that change a count. */
const COUNTED: ReadonlySet<string> = new Set(['|move|', ...RESTORES])

/** More than any move's PP, for a count that no move's own bound holds: Grudge takes them all. */
const ALL = 64

/** A Max Move or a Z-Move under its own name, which spends the PP of a move of the member's. The
 * client names a signature Z-Move by its base move already. */
const standsIn = ({ isMax, isZ }: Move): boolean => Boolean(isMax) || Boolean(isZ)

type Foe = Battle['p1']['team'][number]

/** The client's own rule compares a foe's ability ID with the name `Pressure`, so from Gen 4 on no
 * Pressure counts with it. In Gen 3 no line names the ability, and the client's rule for that
 * generation goes by the species, so it stays. A move that Sleep Talk calls into a Pressure costs one
 * more there, which neither counts. */
const pressurePp = (pp: number, foes: readonly Foe[]): number =>
  pp + foes.filter((foe) => foe.effectiveAbility() === 'pressure').length

/** The client's count of one move: of the team member `index`, or of what it copied. */
interface Used {
  readonly index: number
  readonly id: string
  readonly count: number
  readonly of: keyof Spent
}

/** The client's count of each move of the side's members, by team index and move ID, those that
 * Transform copied apart. */
function usedBy(side: Battle['p1'], restart: boolean): Map<string, Used> {
  const used = new Map<string, Used>()
  for (const pokemon of side.team) {
    const index = teamIndexOf(pokemon)
    for (const slot of pokemon.moveSlots) {
      if (restart) slot.ppUsed = HIGH
      const { ppUsed, id } = slot
      const count = typeof ppUsed === 'number' ? ppUsed : ppUsed[0]
      const of = slot.virtual === true ? 'copied' : 'own'
      used.set(`${String(index)}:${of}:${id}`, { index, id, count, of })
    }
  }
  return used
}

/** Gives each copy a count of its own from its Transform on, and drops it once it is none. */
function followCopies(side: Battle['p1'], { copied }: Spent): void {
  for (const pokemon of side.team) {
    const index = teamIndexOf(pokemon)
    if (!pokemon.volatiles.transform) copied.delete(index)
    else if (!copied.has(index)) copied.set(index, new Map())
  }
}

/** Adds `change` to what the member `index` has spent of the move `id`, kept between none and the
 * move's most. */
function add(
  totals: Totals,
  [index, id, change]: [number, string, number],
  gen: GenerationNum,
): void {
  const member = totals.get(index) ?? new Map<string, number>()
  const move = Dex.forGen(gen).moves.get(id)
  const most = standsIn(move) ? ALL : mostPp(move)
  member.set(id, Math.max(0, Math.min(most, (member.get(id) ?? 0) + change)))
  totals.set(index, member)
}

/** `line` without its `[from]` where that names the move itself, as for a Pursuit that catches a
 * switching foe and a Round that follows another: the client takes the move for a called one, and
 * the user spends its PP all the same. */
function asOwnMove(line: LogLine): LogLine {
  const { from } = line.kwArgs as { from?: string }
  if (line.key !== '|move|' || from !== `move: ${String(line.args[2])}`) return line
  const kwArgs = { ...line.kwArgs }
  Reflect.deleteProperty(kwArgs, 'from')
  return { ...line, kwArgs }
}

/** Puts our rule for Pressure in place of the client's, outside of Gen 3. */
function countPressure(battle: Battle, player: Player): void {
  if (battle.gen.num === 3) return
  for (const one of battle[player].team) Object.assign(one, { getPressurePP: pressurePp })
}

/** Adds what `line` changes to `spent`. */
function count(battle: Battle, player: Player, line: LogLine, spent: Spent): void {
  const key = line.key ?? ''
  if (key === '|move|') countPressure(battle, player)
  const before = COUNTED.has(key) ? usedBy(battle[player], RESTORES.has(key)) : undefined
  battle.add(line.args, line.kwArgs)
  followCopies(battle[player], spent)
  if (before === undefined) return
  for (const [at, { index, id, count: now, of }] of usedBy(battle[player], false)) {
    const change = now - (before.get(at)?.count ?? 0)
    if (change !== 0) add(spent[of], [index, id, change], battle.gen.num)
  }
}

/** The place in `moves` of the move that `standIn` was made from: the first of its type, the first
 * status move for Max Guard, and where no type fits the Normal attack that an ability retyped. */
function madeFrom(standIn: Move, moves: readonly Move[]): number {
  if (standIn.category === 'Status') return moves.findIndex((move) => move.category === 'Status')
  const attack = (type: string) =>
    moves.findIndex((move) => move.category !== 'Status' && move.type === type)
  const own = attack(standIn.type)
  return own === -1 ? attack('Normal') : own
}

/** What the member's `counts` spent of each of its moves `names`. */
function spentOf(
  counts: ReadonlyMap<string, number>,
  names: readonly string[],
  gen: GenerationNum,
): number[] {
  const dex = Dex.forGen(gen)
  const moves = names.map((name) => dex.moves.get(name))
  const spent = moves.map(() => 0)
  for (const [id, number] of counts) {
    const used = dex.moves.get(id)
    const at = standsIn(used)
      ? madeFrom(used, moves)
      : moves.findIndex((move) => move.num === used.num)
    if (at !== -1) spent[at] = (spent[at] ?? 0) + number
  }
  return moves.map((move, at) => Math.min(mostPp(move), spent[at] ?? 0))
}

/** What the log `log` of `player`'s battle has spent. */
export function spentPp(log: string, player: Player = 'p1'): SpentPp {
  const battle = newBattle()
  const { own, copied }: Spent = { own: new Map(), copied: new Map() }
  for (const line of readLines(log)) {
    if (line.key !== undefined) count(battle, player, asOwnMove(line), { own, copied })
  }
  const gen = battle.gen.num
  const ofOwn = (member: number, names: readonly string[]) =>
    spentOf(own.get(member) ?? new Map<string, number>(), names, gen)
  return Object.assign(ofOwn, {
    copied: (member: number, names: readonly string[]) => {
      const counts = copied.get(member)
      return counts && spentOf(counts, names, gen)
    },
  })
}

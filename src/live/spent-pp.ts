// What each member of the player's party has spent of its moves' PP, counted from the battle log
// (#271). Showdown's request shows PP for the Pokémon in place alone, and none for a locked move.
// @pkmn/client counts them as the log goes, with a called move, Leppa Berry and Spite; Pressure it
// misses, so that rule is ours.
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
export type SpentPp = (member: number, moves: readonly string[]) => readonly number[]

/** By team index, what each move has spent, by the move's ID. */
type Totals = Map<number, Map<string, number>>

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

/** The client's own rule compares a foe's ability ID with the name `Pressure`, so no Pressure counts
 * with it outside of Gen 3. */
const pressurePp = (pp: number, foes: readonly Foe[]): number =>
  pp + foes.filter((foe) => foe.effectiveAbility() === 'pressure').length

/** The client's count of each move of the side's members, by team index and move ID. A copy that
 * Transform or Mimic holds for a while is none of them. */
function usedBy(side: Battle['p1'], restart: boolean): Map<string, [number, string, number]> {
  const used = new Map<string, [number, string, number]>()
  for (const pokemon of side.team) {
    const index = teamIndexOf(pokemon)
    for (const slot of pokemon.moveSlots.filter(({ virtual }) => !virtual)) {
      if (restart) slot.ppUsed = HIGH
      const { ppUsed } = slot
      const count = typeof ppUsed === 'number' ? ppUsed : ppUsed[0]
      used.set(`${String(index)}:${slot.id}`, [index, slot.id, count])
    }
  }
  return used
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

/** Adds what `line` changes to `totals`. */
function count(battle: Battle, player: Player, line: LogLine, totals: Totals): void {
  const key = line.key ?? ''
  if (key === '|move|') {
    for (const one of battle[player].team) Object.assign(one, { getPressurePP: pressurePp })
  }
  const before = COUNTED.has(key) ? usedBy(battle[player], RESTORES.has(key)) : undefined
  battle.add(line.args, line.kwArgs)
  if (before === undefined) return
  for (const [at, [index, id, now]] of usedBy(battle[player], false)) {
    const change = now - (before.get(at)?.[2] ?? 0)
    if (change !== 0) add(totals, [index, id, change], battle.gen.num)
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

/** What the log `log` of `player`'s battle has spent. */
export function spentPp(log: string, player: Player = 'p1'): SpentPp {
  const battle = newBattle()
  const totals: Totals = new Map()
  for (const line of readLines(log)) {
    if (line.key !== undefined) count(battle, player, line, totals)
  }
  const dex = Dex.forGen(battle.gen.num)
  return (member, names) => {
    const moves = names.map((name) => dex.moves.get(name))
    const spent = moves.map(() => 0)
    for (const [id, number] of totals.get(member) ?? []) {
      const used = dex.moves.get(id)
      const at = standsIn(used)
        ? madeFrom(used, moves)
        : moves.findIndex((move) => move.num === used.num)
      if (at !== -1) spent[at] = (spent[at] ?? 0) + number
    }
    return moves.map((move, at) => Math.min(mostPp(move), spent[at] ?? 0))
  }
}

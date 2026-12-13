// A player's own Pokémon's spread from Showdown's request (#177, D2): the IVs, EVs and nature that
// give the request's stats and max HP by the game's own stat formula, and Hidden Power's type and
// power where the request shows them. The party list and a summary compute every stat again from
// these, so they show Showdown's numbers. Of all spreads that fit, the one with the fewest EVs,
// then the IVs nearest 31, then Hardy, then any neutral nature. Every stat, nature and Hidden
// Power comes from @pkmn's Gen 5 data. Pure.
import type { Nature, StatID, StatsTable, TypeName } from '@pkmn/data'

import { LiveRefusalError } from './live-refusal.ts'
import { gen5, gen5Specie } from './names.ts'
import { NATURE } from './ruled-set.ts'

/** A Pokémon's spread: the nature by name, an IV and an EV for each stat. */
export interface Spread {
  readonly nature: string
  readonly ivs: StatsTable
  readonly evs: StatsTable
}

/** What the request shows of one Pokémon. */
export interface SpreadWant {
  /** The forme's name, whose base stats count. */
  readonly species: string
  readonly level: number
  /** Every stat, max HP as `hp`. */
  readonly stats: StatsTable
  /** Hidden Power's type, and its power where the request shows it. */
  readonly hiddenPower?: { readonly type: TypeName; readonly power?: number }
  /** The member, as an error names it. */
  readonly who: string
}

/** The top IV, the top EV of one stat and of all six, and the EVs that raise a stat by one at
 * level 100. */
const MAX_IV = 31
const MAX_EV = 252
export const MAX_EVS = 510
const EV_STEP = 4

/** The six stats in @pkmn's order. */
const STATS: readonly StatID[] = [...gen5.stats]

/** One stat's IV and EV. */
interface Pair {
  readonly iv: number
  readonly ev: number
}

/** A spread under one nature with its cost: EVs first, then the IVs' distance from 31. */
interface Scored {
  readonly spread: Spread
  readonly cost: readonly [evs: number, missing: number, nature: number]
}

/** Hardy first, then the other neutral natures, then the rest. */
const natureRank = (nature: Nature) => {
  if (nature.name === NATURE) return 0
  return nature.plus === undefined ? 1 : 2
}

/** For each of an IV's two low bits, which Hidden Power reads, the pair with the fewest EVs and
 * then the highest IV that gives `value`. */
function pairsOf(stat: StatID, value: number, want: SpreadWant, nature: Nature): Pair[] {
  const base = gen5Specie(want.species).baseStats[stat]
  const found = new Map<number, Pair>()
  for (let ev = 0; ev <= MAX_EV; ev += EV_STEP) {
    for (let iv = MAX_IV; iv >= 0; iv -= 1) {
      const fits = gen5.stats.calc(stat, base, iv, ev, want.level, nature) === value
      if (fits && !found.has(iv % 4)) found.set(iv % 4, { iv, ev })
    }
  }
  return [...found.values()]
}

/** Every way to take one pair of each stat's list, in the order of STATS. */
function combinations(lists: readonly Pair[][]): Pair[][] {
  return lists.reduce<Pair[][]>(
    (rows, list) => rows.flatMap((row) => list.map((pair) => [...row, pair])),
    [[]],
  )
}

const tableOf = (pick: (stat: StatID, at: number) => number): StatsTable =>
  Object.fromEntries(STATS.map((stat, at) => [stat, pick(stat, at)])) as unknown as StatsTable

/** Whether `ivs` give the Hidden Power the request shows. */
function meetsHiddenPower(ivs: StatsTable, want: SpreadWant): boolean {
  if (want.hiddenPower === undefined) return true
  const { type, power } = gen5.types.getHiddenPower(ivs)
  return type === want.hiddenPower.type && (want.hiddenPower.power ?? power) === power
}

/** The sum of `part` over a row's pairs. */
const sumOf = (row: readonly Pair[], part: (pair: Pair) => number): number =>
  row.reduce((sum, pair) => sum + part(pair), 0)

/** The cheapest spread that meets the request: `best`, or a cheaper one under `nature`. The cost
 * comes first, since a row's tables and its Hidden Power take far longer. */
function bestUnder(nature: Nature, want: SpreadWant, best: Scored | undefined): Scored | undefined {
  const lists = STATS.map((stat) => pairsOf(stat, want.stats[stat], want, nature))
  const rank = natureRank(nature)
  let found = best
  for (const row of combinations(lists)) {
    const total = sumOf(row, ({ ev }) => ev)
    const cost = [total, sumOf(row, ({ iv }) => MAX_IV - iv), rank] as const
    if (total > MAX_EVS || (found !== undefined && !cheaper(cost, found.cost))) continue
    const ivs = tableOf((_, at) => row[at]?.iv ?? 0)
    if (!meetsHiddenPower(ivs, want)) continue
    const evs = tableOf((_, at) => row[at]?.ev ?? 0)
    found = { spread: { nature: nature.name, ivs, evs }, cost }
  }
  return found
}

const cheaper = (a: Scored['cost'], b: Scored['cost']): boolean => {
  const at = a.findIndex((part, i) => part !== b[i])
  return at !== -1 && (a[at] ?? 0) < (b[at] ?? 0)
}

/** The refusal of a request that no spread meets: the first stat that no IV, EV and nature
 * reaches alone, else the stats together. */
function noSpread(want: SpreadWant): LiveRefusalError {
  const natures = [...gen5.natures]
  const { who, level } = want
  for (const stat of STATS) {
    const value = want.stats[stat]
    if (natures.every((nature) => pairsOf(stat, value, want, nature).length === 0)) {
      const name = gen5.stats.display(stat)
      return new LiveRefusalError(
        `${who}’s ${name} of ${String(value)} lies beyond every IV, EV and nature at level ${String(level)}`,
        { kind: 'spread', who, stat: { name, value, level } },
      )
    }
  }
  const type = want.hiddenPower?.type
  const power = type ? ` and Hidden Power ${type}` : ''
  return new LiveRefusalError(
    `no IVs, nature and EVs within ${String(MAX_EVS)} give ${who} its stats${power}`,
    { kind: 'spread', who, ...(type && { hiddenPower: type }) },
  )
}

/** The spread that gives the request's stats and Hidden Power; refuses the battle by member and
 * stat when none does. */
export function solveSpread(want: SpreadWant): Spread {
  let best: Scored | undefined
  for (const nature of gen5.natures) best = bestUnder(nature, want, best)
  if (best === undefined) throw noSpread(want)
  return best.spread
}

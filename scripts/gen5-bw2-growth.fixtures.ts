// The invented growth data that the growth reader's spec hands to it (#199): a list of species
// constants, a table of experience by level with a column the reader leaves, and the data.json of
// four species with a folder name of their own, under keys and rates of pokebw2's names but numbers
// that no game has. scripts/gen5-fixtures-real.test.ts compares what the reader computes from them
// with the generated numbers.
import type { GrowthInput } from './gen5-bw2-growth.ts'

/** The species the fixture holds, in @pkmn's names: two with an underscore in their folder. */
export const GROWTH_SPECIES = ['Garchomp', 'Mr. Mime', 'Nidoran-F', 'Pikachu'] as const

/** An invented list of constants, the none first as the game's lists have it. */
export const GROWTH_LIST = [
  'SPECIES_NONE = 0',
  'SPECIES_GARCHOMP',
  'SPECIES_MR_MIME',
  'SPECIES_NIDORAN_F',
  'SPECIES_PIKACHU',
].join('\n')

/** An invented table: a row each level from 0 to `last`, one column per rate and an extra column. */
export function growthTable(last = 100, bad = ''): string {
  const rows = Array.from({ length: last + 1 }, (_, level) => {
    const fast = 7777 + level * 13
    const slow = 5555 + level * 29
    return [level, bad === 'GROWTH_FAST' && level === 50 ? 0 : fast, slow, 9].join(',')
  })
  return ['level,GROWTH_FAST,GROWTH_SLOW,EXTRA', ...rows].join('\n')
}

/** A species' data.json with the key the reader takes and one it leaves. */
export const growthJson = (rate: string): string =>
  JSON.stringify({ name: 'Invented', growth_rate: rate, catch_rate: 999 }, null, 4)

/** The reader's input: the list, the table and each species' data.json under its name. */
export const GROWTH_INPUT: GrowthInput = {
  speciesList: GROWTH_LIST,
  table: growthTable(),
  Garchomp: growthJson('GROWTH_SLOW'),
  'Mr. Mime': growthJson('GROWTH_FAST'),
  'Nidoran-F': growthJson('GROWTH_FAST'),
  Pikachu: growthJson('GROWTH_FAST'),
}

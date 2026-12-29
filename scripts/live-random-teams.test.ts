import { Dex } from '@pkmn/dex'
import { describe, expect, it } from 'vitest'

import { randomBattle, type RandomPair } from './live-random-teams'

const PAIRS: readonly (readonly [RandomPair, lead: string])[] = [
  ['plain', 'Orthworm'],
  ['plainDouble', 'Entei'],
  ['ownZoroark', 'Zoroark'],
  ['ownZoroarkDouble', 'Pelipper'],
  ['morpeko', 'Morpeko'],
  ['terapagos', 'Terapagos'],
  ['terapagosDouble', 'Terapagos'],
  ['revival', 'Pawmot'],
  ['plain8', 'Sudowoodo'],
  ['types8', 'Toxicroak'],
  ['ownZoroark8', 'Skarmory'],
  ['plain5', 'Hippowdon'],
  ['foeZoroark5', 'Seaking'],
]

describe('the packed teams of random battles', () => {
  it.each(PAIRS)('unpacks %s: six different Pokémon a side, %s in the lead', (pair, lead) => {
    const { format, teams } = randomBattle(pair)
    const tera = format.startsWith('gen9')
    const species = (player: 'p1' | 'p2') =>
      teams[player].map((set) => Dex.species.get(set.species))
    expect(
      species('p1')
        .slice(0, 2)
        .map(({ baseSpecies }) => baseSpecies),
    ).toContain(lead)
    for (const player of ['p1', 'p2'] as const) {
      expect(species(player).every(({ exists }) => exists)).toBe(true)
      expect(new Set(species(player).map(({ num }) => num)).size).toBe(6)
      const moves = teams[player].flatMap((set) => set.moves.map((move) => Dex.moves.get(move)))
      expect(moves.length).toBeGreaterThan(18)
      expect(moves.every(({ exists }) => exists)).toBe(true)
      for (const { level, ability, teraType } of teams[player]) {
        expect([level > 60 && level <= 100, ability !== '', Boolean(teraType)]).toEqual([
          true,
          true,
          tera,
        ])
      }
    }
  })
})

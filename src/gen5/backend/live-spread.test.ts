import type { StatsTable } from '@pkmn/data'
import { describe, expect, it } from 'vitest'

import { refusalOf } from './live-refusal'
import { solveSpread, type Spread } from './live-spread'
import { gen5, gen5Specie, natureEntry } from './names'

const FULL = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }
const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

/** The stats the game computes for `spread` at `level`, max HP among them. */
function statsOf(species: string, level: number, { nature, ivs, evs }: Spread): StatsTable {
  const base = gen5Specie(species).baseStats
  const entry = natureEntry(nature)
  const stat = (key: keyof StatsTable) =>
    gen5.stats.calc(key, base[key], ivs[key], evs[key], level, entry)
  return {
    hp: stat('hp'),
    atk: stat('atk'),
    def: stat('def'),
    spa: stat('spa'),
    spd: stat('spd'),
    spe: stat('spe'),
  }
}

// Scene: Showdown's request gives a player's stats and max HP, not the spread behind them. The
// party list computes every stat again from IVs, EVs and nature, so the backend solves them.
describe('solveSpread', () => {
  const REAL: readonly { species: string; spread: Spread; hiddenPower?: boolean }[] = [
    {
      species: 'Rotom-Wash',
      spread: { nature: 'Bold', ivs: FULL, evs: { ...NONE, hp: 252, def: 252, spe: 4 } },
    },
    {
      species: 'Starmie',
      spread: {
        nature: 'Timid',
        ivs: { ...FULL, atk: 30, spa: 30, spe: 30 },
        evs: { ...NONE, hp: 4, spa: 252, spe: 252 },
      },
      hiddenPower: true,
    },
    {
      species: 'Shedinja',
      spread: { nature: 'Adamant', ivs: FULL, evs: { ...NONE, atk: 252, spe: 252, spd: 4 } },
    },
    {
      species: 'Ferrothorn',
      spread: {
        nature: 'Relaxed',
        ivs: { ...FULL, spe: 0 },
        evs: { ...NONE, hp: 252, def: 88, spd: 168 },
      },
    },
    { species: 'Blissey', spread: { nature: 'Hardy', ivs: FULL, evs: NONE } },
  ]

  it.each(REAL)('gives back the spread of $species', ({ species, spread, hiddenPower }) => {
    const stats = statsOf(species, 100, spread)
    const power = gen5.types.getHiddenPower(spread.ivs)
    const want = { species, level: 100, stats, who: species }
    const solved = solveSpread(hiddenPower ? { ...want, hiddenPower: power } : want)
    expect(solved).toEqual(spread)
  })

  it('meets the Hidden Power type alone where the request gives no power', () => {
    const spread: Spread = {
      nature: 'Modest',
      ivs: { ...FULL, hp: 30, atk: 2, spa: 30 },
      evs: { ...NONE, hp: 4, spa: 252, spe: 252 },
    }
    const stats = statsOf('Latios', 100, spread)
    const { type } = gen5.types.getHiddenPower(spread.ivs)
    const solved = solveSpread({
      species: 'Latios',
      level: 100,
      stats,
      who: 'Latios',
      hiddenPower: { type },
    })
    expect(gen5.types.getHiddenPower(solved.ivs).type).toBe(type)
    expect(statsOf('Latios', 100, solved)).toEqual(stats)
  })

  // Scene: a custom game lets in a team that no legal spread gives; the page refuses it at the
  // start, before the emulator runs.
  it('refuses by member and stat a stat no spread reaches', () => {
    const stats = {
      ...statsOf('Rotom-Wash', 100, REAL[0]?.spread ?? { nature: 'Hardy', ivs: FULL, evs: NONE }),
      spe: 999,
    }
    const want = { species: 'Rotom-Wash', level: 100, stats, who: 'Wash' }
    expect(() => solveSpread(want)).toThrow(/Wash.*Spe.*999/)
    expect(refusalOf(() => solveSpread(want))).toEqual({
      kind: 'spread',
      who: 'Wash',
      stat: { name: 'Spe', value: 999, level: 100 },
    })
  })

  it('refuses by member stats that need more EVs than a Pokémon holds', () => {
    const spread = { nature: 'Hardy', ivs: FULL, evs: { ...NONE, atk: 252, def: 252, spa: 252 } }
    const want = { species: 'Snorlax', level: 100, stats: statsOf('Snorlax', 100, spread) }
    expect(() => solveSpread({ ...want, who: 'Lax' })).toThrow(/Lax/)
    expect(refusalOf(() => solveSpread({ ...want, who: 'Lax' }))).toEqual({
      kind: 'spread',
      who: 'Lax',
    })
    const fire = { ...want, who: 'Lax', hiddenPower: { type: 'Fire' as const } }
    expect(refusalOf(() => solveSpread(fire))).toEqual({
      kind: 'spread',
      who: 'Lax',
      hiddenPower: 'Fire',
    })
  })
})

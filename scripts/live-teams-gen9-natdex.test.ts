// The National Dex teams (#252): what the module's runs and the practice runs need of them. The
// pinned server's validator checks the practice teams in live-teams-server.test.ts.
import { Dex, TeamValidator } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { FORMAT_LABELS } from '../src/web/practice/live-names.ts'
import {
  NATDEX_DOUBLES_FAR,
  NATDEX_DOUBLES_NEAR,
  NATDEX_FAR,
  NATDEX_NEAR,
  NATDEX_ULTRA,
  ULTRA_RULE,
  withUltra,
} from './live-teams-gen9-natdex.ts'
import { PRACTICE_TEAMS } from './live-teams.ts'

const SINGLE = 'gen9nationaldex'
const DOUBLE = 'gen9nationaldexdoubles'

const itemsOf = (sets: readonly PokemonSet[]) => sets.map(({ item }) => Dex.items.get(item))
const stones = (sets: readonly PokemonSet[]) => itemsOf(sets).filter((item) => item.megaStone)

/** The sets whose crystal fits a move of theirs of the category `category`. */
const crystalMoves = (sets: readonly PokemonSet[], category: 'status' | 'attack') =>
  sets.filter(({ item, moves }) => {
    const type = Dex.items.get(item).zMoveType
    return moves
      .map((name) => Dex.moves.get(name))
      .some(
        (move) => move.type === type && (move.category === 'Status') === (category === 'status'),
      )
  })

/** The sets that hold a species' own crystal. */
const ownCrystals = (sets: readonly PokemonSet[]) =>
  itemsOf(sets).filter((item) => item.zMoveFrom !== undefined)

describe('the National Dex sample teams', () => {
  it('stand after the older teams, two of each format, with their words', () => {
    expect(PRACTICE_TEAMS.slice(14).map(({ format }) => format)).toEqual([
      SINGLE,
      SINGLE,
      DOUBLE,
      DOUBLE,
    ])
    expect(PRACTICE_TEAMS.slice(14).map(({ sets }) => sets)).toEqual([
      NATDEX_NEAR,
      NATDEX_FAR,
      NATDEX_DOUBLES_NEAR,
      NATDEX_DOUBLES_FAR,
    ])
    expect(FORMAT_LABELS[SINGLE]).toBe('National Dex')
    expect(FORMAT_LABELS[DOUBLE]).toBe('National Dex Doubles')
  })

  it('hold a Mega Stone and every kind of Z-Crystal on the near side', () => {
    for (const sets of [NATDEX_NEAR, NATDEX_DOUBLES_NEAR]) {
      expect(stones(sets)).toHaveLength(1)
      expect(crystalMoves(sets, 'attack').length).toBeGreaterThan(0)
      expect(crystalMoves(sets, 'status').length).toBeGreaterThan(0)
      expect(ownCrystals(sets).length).toBeGreaterThan(0)
    }
  })

  // Scene: Incineroar holds no stone and no crystal, so Showdown offers it Terastallization.
  it('give the double a member that can terastallize', () => {
    const free = NATDEX_DOUBLES_NEAR.filter(({ item }) => {
      const found = Dex.items.get(item)
      return !found.megaStone && !found.zMove
    })
    expect(free.map(({ species }) => species)).toContain('Incineroar')
  })

  it('hold nothing that a run cannot compare', () => {
    const hidden = new Set(['Illusion', 'Regenerator', 'Natural Cure'])
    for (const sets of [NATDEX_NEAR, NATDEX_FAR, NATDEX_DOUBLES_NEAR, NATDEX_DOUBLES_FAR]) {
      expect(sets.filter(({ ability }) => hidden.has(ability))).toEqual([])
    }
  })

  // National Dex bans Necrozma-Dusk-Mane, so the module's runs allow it by a custom rule.
  it.each([
    [SINGLE, NATDEX_NEAR],
    [DOUBLE, NATDEX_DOUBLES_NEAR],
  ])('take Necrozma with Ultranecrozium Z into %s under the custom rule', (format, team) => {
    expect(Dex.items.get(NATDEX_ULTRA.item).name).toBe('Ultranecrozium Z')
    const sets = withUltra(team)
    expect(sets.at(-1)).toBe(NATDEX_ULTRA)
    expect(new TeamValidator(format).validateTeam(structuredClone(sets))).not.toBeNull()
    expect(
      new TeamValidator(`${format}${ULTRA_RULE}`).validateTeam(structuredClone(sets)),
    ).toBeNull()
  })
})

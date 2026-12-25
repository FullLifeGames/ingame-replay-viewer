// The practice battle's Champions teams (#252). The server's validator checks them in
// live-teams-server.test.ts; here stands what the runs need of them.
import { Dex, toID } from '@pkmn/dex'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { FORMAT_LABELS } from '../src/web/practice/live-names.ts'
import { PRACTICE_TEAMS } from './live-teams.ts'

const OU = 'gen9championsou'
const VGC = 'gen9championsvgc2026regmd'
const teams = PRACTICE_TEAMS.slice(10, 14)

/** The items of a team that are a Mega Stone, as @pkmn's Dex knows them. */
const stonesOf = (sets: readonly PokemonSet[]) =>
  sets.map(({ item }) => Dex.items.get(item)).filter((item) => item.megaStone !== undefined)

const movesOf = (sets: readonly PokemonSet[]) =>
  sets.flatMap(({ moves }) => moves.map((name) => Dex.moves.get(name)))

describe('the Champions sample teams', () => {
  it('stand after the older teams, two of OU and two of VGC, with their words', () => {
    expect(teams.map(({ format }) => format)).toEqual([OU, OU, VGC, VGC])
    expect([FORMAT_LABELS[OU], FORMAT_LABELS[VGC]]).toEqual([
      'Champions OU',
      'Champions VGC 2026 Reg M-D',
    ])
  })

  it('hold six species, a Mega Stone and no item twice', () => {
    for (const { name, sets } of teams) {
      expect(new Set(sets.map(({ species }) => Dex.species.get(species).num)).size, name).toBe(6)
      expect(new Set(sets.map(({ item }) => toID(item))).size, name).toBe(6)
      expect(stonesOf(sets).length, name).toBeGreaterThanOrEqual(1)
    }
  })

  it('hold nothing that a run cannot compare', () => {
    const hidden = new Set(['illusion', 'regenerator', 'naturalcure'])
    for (const { sets } of teams) {
      expect(sets.filter(({ ability }) => hidden.has(toID(ability)))).toEqual([])
    }
  })

  it('give each VGC team a move at both foes and one that hits the ally too', () => {
    for (const { name, sets } of teams.filter(({ format }) => format === VGC)) {
      const targets = movesOf(sets).map(({ target }) => target)
      expect(targets, name).toContain('allAdjacentFoes')
      expect(targets, name).toContain('allAdjacent')
    }
  })
})

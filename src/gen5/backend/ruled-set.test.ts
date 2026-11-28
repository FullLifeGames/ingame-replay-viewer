import { describe, expect, it } from 'vitest'

import { replayScript } from '../../script/testing.ts'
import { ruledAbility } from './ruled-set.ts'
import { leadAbilityFallbacks, partyTeams } from './teams.ts'

// The invented font of these specs: every printable ASCII character.
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')

// Built once, outside the specs' time limit.
const GEN1 = replayScript('smogtours-gen1ou-995161')
const GEN2 = replayScript('gen2ou-2718267553')

/** Abilities whose handlers run as their Pokémon comes in; among them the Gen 5 first abilities
 * of the leads of both replays. */
const MEMBER_IN = ['ABILITY_PRESSURE', 'ABILITY_INTIMIDATE']

const both = (teams: ReturnType<typeof partyTeams>) => [...teams.parties.near, ...teams.parties.far]

// Scene: Zapdos leads Gen 1's replay, and Black 2 would show its Pressure, which no Gen 1 Pokémon
// has (#139, D2). Gen 1 knows no ability and no held item.
describe('a Gen 1 replay’s parties', () => {
  it('write no ability for any member, and list no ability the game shows', () => {
    const mons = both(partyTeams(GEN1, ASCII))
    expect(mons.map((mon) => mon.ability)).toEqual(mons.map(() => undefined))
    expect(leadAbilityFallbacks(GEN1, MEMBER_IN)).toEqual([])
  })

  // A guard: a Gen 1 log never reveals an item, so the rule gives none.
  it('write no item for any member', () => {
    expect(both(partyTeams(GEN1, ASCII)).filter((mon) => mon.item !== undefined)).toEqual([])
  })
})

// Scene: Raikou leads the far side of Gen 2's replay, and Black 2 would show its Pressure.
describe('a Gen 2 replay’s parties', () => {
  it('write no ability for any member, and list no ability the game shows', () => {
    const teams = partyTeams(GEN2, ASCII)
    expect(teams.parties.far[0]).toMatchObject({ species: 'Raikou' })
    expect(both(teams).filter((mon) => mon.ability !== undefined)).toEqual([])
    expect(leadAbilityFallbacks(GEN2, MEMBER_IN)).toEqual([])
  })
})

// Scene: a member the log shows no ability of takes its species' first one in the battle's
// generation, as @pkmn holds it.
describe('the ruled ability', () => {
  it('is the revealed one, else the species’ first in the battle’s generation', () => {
    expect(ruledAbility({ moves: [], ability: 'Rock Head' }, 'Aerodactyl', 4)).toBe('Rock Head')
    expect(ruledAbility({ moves: [] }, 'Rotom-Heat', 4)).toBe('Levitate')
    expect(ruledAbility({ moves: [] }, 'Zapdos', 3)).toBe('Pressure')
    expect(ruledAbility({ moves: [] }, 'Zapdos', 2)).toBeUndefined()
  })

  it('fails by name on a species its generation lacks', () => {
    expect(() => ruledAbility({ moves: [] }, 'Ferrothorn', 3)).toThrow(
      'no Gen 3 species Ferrothorn',
    )
  })
})

import { describe, expect, it } from 'vitest'

import { teamSizeDetail, unrevealedSetDetail } from '../../script/details-team.ts'
import type { BattleScript } from '../../script/events.ts'
import { replayScript } from '../../script/testing.ts'
import type { Side } from '../../script/types.ts'
import { ruledAbility } from './ruled-set.ts'
import { sentIn } from './slots.ts'
import { leadAbilityFallbacks, partyTeams } from './teams.ts'

// The invented font of these specs: every printable ASCII character.
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')

// Built once, outside the specs' time limit.
const GEN1 = replayScript('smogtours-gen1ou-995161')
const GEN2 = replayScript('gen2ou-2718267553')
const GEN3 = replayScript('gen3ou-2717564545')
const GEN4 = replayScript('gen4ou-2719079523')
const GEN5 = replayScript('gen5ou-2718717830')

/** Abilities whose handlers run as their Pokémon comes in; among them the Gen 5 first abilities
 * of the leads of both replays. */
const MEMBER_IN = ['ABILITY_PRESSURE', 'ABILITY_INTIMIDATE']

/** The line where `side`'s `species` is first sent in. */
function firstIn(script: BattleScript, side: Side, species: string): number {
  const index = script.teams[side].findIndex((member) => member.species === species)
  const found = script.events.find((event) => sentIn(event, side) === index)
  if (found === undefined) throw new Error(`the ${side} side’s ${species} never comes in`)
  return found.line
}

/** The line of `side`'s `|teamsize|`. */
function teamSizeLine(script: BattleScript, side: Side): number {
  const found = script.events.find((event) => event.kind === 'teamSize' && event.side === side)
  if (found === undefined) throw new Error(`no teamsize line of the ${side} side`)
  return found.line
}

/** The name the log gives the player on `side`; throws on a log that names none. */
function playerName(script: BattleScript, side: Side): string {
  const found = script.events.find((event) => event.kind === 'player' && event.side === side)
  if (found?.kind !== 'player') throw new Error(`no player line of the ${side} side`)
  return found.name
}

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
    expect(ruledAbility({ moves: [] }, 'Zapdos', 3)).toBe('Pressure')
    expect(ruledAbility({ moves: [] }, 'Zapdos', 2)).toBeUndefined()
  })

  // Scene: the log sends in Zoroark under its own name. UpdatePartyIllusionDisguises would show it
  // as the last healthy Pokémon of its party (#159).
  it('is none for Zoroark, whose Illusion the game would put a disguise on', () => {
    expect(ruledAbility({ moves: [] }, 'Zoroark', 5)).toBeUndefined()
    expect(ruledAbility({ moves: [], ability: 'Illusion' }, 'Zoroark', 5)).toBeUndefined()
  })

  it('fails by name on a species its generation lacks', () => {
    expect(() => ruledAbility({ moves: [] }, 'Ferrothorn', 3)).toThrow(
      'no Gen 3 species Ferrothorn',
    )
  })
})

// Scene: Gen 5's near Thundurus-Therian and Gen 4's near Rotom-Heat come in, and the log shows
// no ability of either. Black 2 draws each in its own form (#140), so each holds its forme's first
// ability in the battle's generation, not its base species' (#140, D5).
describe('a forme the log shows no ability of', () => {
  const nearMon = (script: BattleScript, species: string) =>
    partyTeams(script, ASCII).parties.near.find((mon) => mon.species === species)

  it('holds its forme’s first ability in the battle’s generation', () => {
    expect(ruledAbility({ moves: [] }, 'Thundurus-Therian', 5)).toBe('Volt Absorb')
    expect(ruledAbility({ moves: [] }, 'Rotom-Heat', 4)).toBe('Levitate')
  })

  it('is written into the party with that ability', () => {
    expect(nearMon(GEN5, 'Thundurus-Therian')).toMatchObject({ ability: 'Volt Absorb' })
    expect(nearMon(GEN4, 'Rotom-Heat')).toMatchObject({ ability: 'Levitate' })
  })

  it('holds the revealed ability over its forme’s', () => {
    expect(ruledAbility({ moves: [], ability: 'Prankster' }, 'Thundurus-Therian', 5)).toBe(
      'Prankster',
    )
    expect(ruledAbility({ moves: [], ability: 'Pressure' }, 'Rotom-Heat', 4)).toBe('Pressure')
  })
})

// Scene: Gen 4's near Aerodactyl and far Latias come in and do nothing the log shows. Each plays
// with what the rule gives it, and the list says what that is (#139, D4).
describe('a member the log reveals nothing of', () => {
  it('is listed at its first switch-in with what Black 2 holds it with, in line order', () => {
    const rows = partyTeams(GEN4, ASCII).fallbacks.filter((one) => one.kind === 'set')
    expect(rows).toEqual([
      {
        line: firstIn(GEN4, 'far', 'Latias'),
        kind: 'set',
        detail: unrevealedSetDetail('Latias', { ability: 'Levitate', gen: 4 }),
      },
      {
        line: firstIn(GEN4, 'near', 'Aerodactyl'),
        kind: 'set',
        detail: unrevealedSetDetail('Aerodactyl', { ability: 'Rock Head', gen: 4 }),
      },
    ])
  })

  it('holds no ability where its generation knows none', () => {
    const rows = partyTeams(GEN2, ASCII).fallbacks.filter((one) => one.kind === 'set')
    expect(rows.map((one) => one.detail)).toEqual([unrevealedSetDetail('Gengar', undefined)])
  })
})

// Scene: the Gen 3 replay's far side brings 6 Pokémon, and the log shows 3. Black 2's party holds
// the 3 alone, and the list says so at the far side's team size (#139, D5), naming the team by its
// trainer's name in the log (#170).
describe('a team larger than the members the log shows', () => {
  it('is listed once at its team size, and a whole team not at all', () => {
    const rows = partyTeams(GEN3, ASCII).fallbacks.filter((one) => one.kind === 'team')
    expect(rows).toEqual([
      {
        line: teamSizeLine(GEN3, 'far'),
        kind: 'team',
        detail: teamSizeDetail(3, 6, playerName(GEN3, 'far')),
      },
    ])
    expect(partyTeams(GEN3, ASCII).parties.far).toHaveLength(3)
  })
})

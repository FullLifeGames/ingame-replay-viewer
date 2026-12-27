import type { ID, StatsTable } from '@pkmn/data'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import type { BattleScript } from '../../script/events'
import type { WrittenPkm } from '../pkm-fields'
import { pkmFormat } from '../pkm-members'
import { liveTeams } from './live-party'
import { setOf, startedBattle } from './live-testing'
import { gen5, gen5Ability, gen5Item, gen5Move, gen5Species, natureEntry } from './names'
import { type PartyMon, trainerOt, writtenMon } from './party-mon'
import { REPLAY_NUMBERS } from './replay.fixtures'
import { partyTeams } from './teams'
import { refusalOf } from './live-refusal'

// Every number of the game is invented (replay.fixtures.ts); species, moves, items and abilities go
// by @pkmn's dex numbers, which in Gen 5 the game shares. The battles run in @pkmn/sim.

const FORMAT = pkmFormat(REPLAY_NUMBERS)
const { chars } = REPLAY_NUMBERS.font
const EXP = REPLAY_NUMBERS.growth.exp
const RATES = REPLAY_NUMBERS.growth.rates
const FULL = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }
const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }

const ROTOM = setOf('Rotom-Wash', ['Hydro Pump', 'Volt Switch', 'Will-O-Wisp', 'Pain Split'], {
  item: 'Leftovers',
  ability: 'Levitate',
  nature: 'Bold',
  evs: { ...NONE, hp: 252, def: 252, spe: 4 },
})
const STARMIE = setOf('Starmie', ['Hidden Power Fire', 'Return', 'Surf', 'Recover'], {
  name: 'Star',
  item: 'Life Orb',
  ability: 'Natural Cure',
  nature: 'Timid',
  ivs: { ...FULL, atk: 30, spa: 30, spe: 30 },
  evs: { ...NONE, hp: 4, spa: 252, spe: 252 },
  shiny: true,
})
const LATIOS = setOf('Latios', ['Draco Meteor', 'Hidden Power Ground'], {
  item: 'Choice Specs',
  ability: 'Levitate',
  nature: 'Modest',
  ivs: { ...FULL, spa: 30, spd: 30 },
  evs: { ...NONE, hp: 4, spa: 252, spe: 252 },
})
const SHEDINJA = setOf('Shedinja', ['Shadow Sneak', 'X-Scissor'], {
  item: 'Focus Sash',
  ability: 'Wonder Guard',
  nature: 'Serious',
})
const POLITOED = setOf('Politoed', ['Scald'], {
  name: 'Toad',
  ability: 'Drizzle',
  item: 'Leftovers',
})
const FERROTHORN = setOf('Ferrothorn', ['Gyro Ball'], { ability: 'Iron Barbs', item: 'Leftovers' })
const FOES = [POLITOED, FERROTHORN]

/** Each Pokémon of `mons` as the park would write it. */
const writtenOf = (mons: readonly PartyMon[]): WrittenPkm[] =>
  mons.map((mon, salt) =>
    writtenMon(mon, { ot: trainerOt('p1'), salt, format: FORMAT, forms: REPLAY_NUMBERS.forms }),
  )

/** The near party of a battle of `near` against FOES, as written. */
function nearOf(near: PokemonSet[]) {
  const { script, request } = startedBattle({ p1: near, p2: FOES })
  const teams = liveTeams(script, request, REPLAY_NUMBERS)
  return { request, mons: teams.parties.near, written: writtenOf(teams.parties.near) }
}

// Scene: the player's own Pokémon come from Showdown's request, not from what the log reveals.
describe('the near party from the request', () => {
  it('holds the request’s four moves with full PP, its item, its ability and its forme', () => {
    const { request, written } = nearOf([ROTOM, STARMIE])
    const [lead] = written
    const active = request.active[0]?.moves ?? []
    expect(lead?.species).toBe(gen5Species('Rotom-Wash').num)
    expect(lead?.form).toBe(REPLAY_NUMBERS.forms['Rotom-Wash'])
    expect(lead?.moves).toEqual(
      ROTOM.moves.map((name, i) => ({
        move: gen5Move(name),
        pp: (active[i] as { maxpp?: number } | undefined)?.maxpp,
        ppUps: 3,
      })),
    )
    expect(lead?.item).toBe(gen5Item('Leftovers'))
    expect(lead?.ability).toBe(gen5Ability('Levitate'))
  })

  it('writes Hidden Power by its type, and by its power where the active list shows it', () => {
    const { written } = nearOf([STARMIE, LATIOS])
    const [starmie, latios] = written
    const hiddenPower = gen5Move('Hidden Power')
    expect([starmie?.moves[0]?.move, latios?.moves[1]?.move]).toEqual([hiddenPower, hiddenPower])
    const of = (one?: WrittenPkm) => gen5.types.getHiddenPower(one?.ivs ?? FULL)
    expect(of(starmie)).toEqual({ type: 'Fire', power: 70 })
    expect(of(latios).type).toBe('Ground')
    expect(latios?.moves[0]?.ppUps).toBe(3)
  })

  it('gives the party list Showdown’s numbers', () => {
    const { request, mons, written } = nearOf([ROTOM, STARMIE, LATIOS, SHEDINJA])
    const stats = written.map((one, i) => {
      const nature = natureEntry(mons[i]?.nature ?? '')
      const base = gen5.species.get(mons[i]?.species ?? '')?.baseStats ?? FULL
      const evs = one.evs ?? NONE
      const ivs = one.ivs ?? FULL
      const calc = (key: keyof StatsTable) =>
        gen5.stats.calc(key, base[key], ivs[key], evs[key], one.level, nature)
      const each = [evs.hp, evs.atk, evs.def, evs.spa, evs.spd, evs.spe]
      expect(each.reduce((sum, ev) => sum + ev, 0)).toBeLessThanOrEqual(510)
      expect(Math.max(...each)).toBeLessThanOrEqual(255)
      return {
        hp: calc('hp'),
        atk: calc('atk'),
        def: calc('def'),
        spa: calc('spa'),
        spd: calc('spd'),
        spe: calc('spe'),
        maxHp: one.maxHp,
        shown: one.stats,
      }
    })
    expect(stats).toEqual(
      request.side.pokemon.map(({ maxhp, stats: { atk, def, spa, spd, spe } }) => ({
        hp: maxhp,
        atk,
        def,
        spa,
        spd,
        spe,
        maxHp: maxhp,
        shown: { atk, def, spe, spa, spd },
      })),
    )
    expect(mons.map(({ nature }) => nature)).toEqual(['Bold', 'Timid', 'Modest', 'Hardy'])
  })

  // Scene: the near team brings a Blissey at level 50; the game computes the level from the
  // experience of the species' growth rate.
  it('writes the experience of a member’s level by its species’ rate', () => {
    const low = setOf('Blissey', ['Soft-Boiled'], {
      name: 'Egg',
      level: 50,
      ability: 'Natural Cure',
    })
    const { mons, written } = nearOf([ROTOM, low, SHEDINJA])
    expect(mons.map(({ level }) => level)).toEqual([100, 50, 100])
    const lists = ['rotom', 'blissey', 'shedinja'].map((id) => EXP[RATES[id] ?? ''])
    expect(written.map(({ exp }) => exp)).toEqual([
      lists[0]?.[100],
      lists[1]?.[50],
      lists[2]?.[100],
    ])
    expect(written[1]?.level).toBe(50)
  })

  // Scene: a forme has no rate of its own; Rotom-Wash takes Rotom's.
  it('gives a forme its base species’ rate', () => {
    const { written } = nearOf([ROTOM])
    expect(written[0]?.exp).toBe(EXP[RATES.rotom ?? '']?.[100])
  })

  it('throws by species on a species the growth numbers lack', () => {
    const { script, request } = startedBattle({ p1: [ROTOM], p2: FOES })
    const numbers = { ...REPLAY_NUMBERS, growth: { ...REPLAY_NUMBERS.growth, rates: {} } }
    expect(() => liveTeams(script, request, numbers)).toThrow(/Rotom/)
  })

  // Scene: the request names a move that Gen 5 lacks, which a custom rule could let in.
  it('refuses a near move that Gen 5 lacks by its ID', () => {
    const { script, request } = startedBattle({ p1: [ROTOM], p2: FOES })
    const [rotom] = request.side.pokemon
    const odd = rotom && { ...rotom, moves: ['moonblast' as ID, ...rotom.moves.slice(1)] }
    const doctored = { ...request, side: { ...request.side, pokemon: odd ? [odd] : [] } }
    expect(refusalOf(() => liveTeams(script, doctored, REPLAY_NUMBERS))).toEqual({
      kind: 'move',
      id: 'moonblast',
    })
  })

  // Scene: the game disguises the player's Zoroark itself, from the ability the party holds (#199).
  it('writes Illusion for a near Zoroark', () => {
    const fox = setOf('Zoroark', ['Night Daze'], { name: 'Fox', ability: 'Illusion' })
    const { script, request } = startedBattle({ p1: [ROTOM, fox], p2: FOES })
    const { near } = liveTeams(script, request, REPLAY_NUMBERS).parties
    expect(near.map(({ ability }) => ability)).toEqual(['Levitate', 'Illusion'])
    expect(writtenOf(near)[1]?.ability).toBe(gen5Ability('Illusion'))
  })
})

// Scene: a Ditto leads and copies its foe before turn 1, or its Imposter fails on Showdown, as
// against a Zoroark in a disguise. The game's own entry plays the Imposter of a party member that has it.
describe('the player’s Pokémon that lead with Imposter', () => {
  const DITTO = setOf('Ditto', ['Transform'], { ability: 'Imposter' })
  const ZOROARK = setOf('Zoroark', ['Splash'], { ability: 'Illusion' })
  const abilities = (near: PokemonSet[], far: PokemonSet[], format?: string) => {
    const { script, request } = startedBattle({ p1: near, p2: far }, format ? { format } : {})
    return liveTeams(script, request, REPLAY_NUMBERS).parties.near.map(({ ability }) => ability)
  }

  it('hold it where the log shows the copy, and on the bench', () => {
    expect(abilities([DITTO, ROTOM], FOES)).toEqual(['Imposter', 'Levitate'])
    expect(abilities([ROTOM, DITTO], [ZOROARK, FERROTHORN])).toEqual(['Levitate', 'Imposter'])
  })

  it('hold no ability where the log shows no copy', () => {
    expect(abilities([DITTO, ROTOM], [ZOROARK, FERROTHORN])).toEqual([undefined, 'Levitate'])
  })

  it('are told apart by their place in a double', () => {
    const near = [DITTO, setOf('Ditto', ['Transform'], { ability: 'Imposter', name: 'Blob' })]
    // The left one faces the foe's right one, Zoroark in the looks of its last Pokémon.
    const far = [FERROTHORN, ZOROARK, POLITOED]
    expect(abilities(near, far, 'gen5doublescustomgame')).toEqual([undefined, 'Imposter'])
  })
})

// Scene: the far party is fixed at the first menu; a far ability the log has not shown by then
// stays unknown, so the game holds none.
describe('the far party from Team Preview', () => {
  it('holds no ability for a foe’s Pokémon until the log shows one', () => {
    const { script, request } = startedBattle({ p1: [ROTOM], p2: FOES })
    const far = liveTeams(script, request, REPLAY_NUMBERS).parties.far
    expect(far.map(({ species, ability }) => [species, ability])).toEqual([
      ['Politoed', 'Drizzle'],
      ['Ferrothorn', undefined],
    ])
    const [, unshown] = writtenOf(far)
    expect(unshown?.ability).toBe(FORMAT.pkm.abilities.ABILITY_NONE)
    const replay = partyTeams(script, chars).parties.far
    const first = gen5.species.get('Ferrothorn')?.abilities[0]
    expect(replay.find(({ species }) => species === 'Ferrothorn')?.ability).toBe(first)
  })

  it('refuses a battle with no Team Preview by name', () => {
    const { script, request } = startedBattle({ p1: [ROTOM], p2: FOES })
    const unpreviewed: { -readonly [K in keyof BattleScript]: BattleScript[K] } = { ...script }
    delete unpreviewed.preview
    expect(refusalOf(() => liveTeams(unpreviewed, request, REPLAY_NUMBERS))).toEqual({
      kind: 'preview',
    })
  })

  it('writes the foe lead first with its nickname, the rest in preview order by species', () => {
    const arceus = setOf('Arceus-Fire', ['Judgment'], { item: 'Flame Plate', ability: 'Multitype' })
    const p2 = [FERROTHORN, arceus, POLITOED, setOf('Blissey', ['Soft-Boiled'])]
    const { script, request } = startedBattle({ p1: [ROTOM], p2 }, { leads: { p1: 1, p2: 3 } })
    const far = liveTeams(script, request, REPLAY_NUMBERS).parties.far
    expect(far.map(({ species, name, nicknamed }) => [species, name, nicknamed])).toEqual([
      ['Politoed', 'Toad', true],
      ['Ferrothorn', 'Ferrothorn', false],
      ['Arceus', 'Arceus', false],
      ['Blissey', 'Blissey', false],
    ])
    expect(far.map(({ moves, item }) => [moves, item])).toEqual(far.map(() => [[], undefined]))
  })
})

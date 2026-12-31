import { Dex, Teams, TeamValidator, toID } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { ILLUSION } from '../src/gen5/backend/ruled-set.ts'
import { Gen9Game } from '../src/gen3/live-sim-testing.ts'
import { LIVE_TEAMS, LiveGame, setOf } from '../src/gen5/backend/live-testing.ts'
import { playsRandom, RANDOM_FORMATS } from '../src/live/random-formats.ts'
import {
  FORMAT_LABELS,
  PRACTICE_FORMAT,
  PRACTICE_FORMATS,
  PRACTICE_RANDOM_FORMATS,
} from '../src/web/practice/live-names.ts'
import { GEN9_TEAM_A, GEN9_TEAM_REVIVAL } from './live-teams-gen9.ts'
import { foeTeam, offeredTeams, packedTeams, PRACTICE_TEAMS, randomTeam } from './live-teams.ts'

/** What a packed set must keep, as IDs: the pack writes IDs, and the unpack keeps them. */
const idsOf = (set: PokemonSet) => ({
  species: toID(set.species),
  item: toID(set.item),
  ability: toID(set.ability),
  moves: set.moves.map(toID),
  nature: toID(set.nature),
  evs: set.evs,
})

describe('the practice battle’s sample teams', () => {
  // Scene: one browser run plays a battle in a spec and packs the sample teams in the next. The
  // simulator gives a member named after its forme, such as Landorus-Therian, its species' name.
  it.each([
    ['Gen 5', LiveGame],
    ['Gen 9', Gen9Game],
  ])('stay as they are after a battle of the %s specs’ simulator', (_, Game) => {
    const teams = { p1: [setOf('Landorus-Therian', ['Earthquake'])], p2: [...LIVE_TEAMS.p2] }
    const before = structuredClone(teams)
    new Game(teams)
    expect(teams).toEqual(before)
  })

  it('each sample team passes its own format at level 100, and the game can play it', () => {
    expect(PRACTICE_FORMAT).toBe('gen5ou')
    expect(PRACTICE_TEAMS.map(({ format }) => format)).toEqual([
      'gen5ou',
      'gen5ou',
      'gen9ou',
      'gen9ou',
      'gen5doublesou',
      'gen5doublesou',
      'gen9doublesou',
      'gen9doublesou',
      'gen9vgc2025regi',
      'gen9vgc2025regi',
      'gen9championsou',
      'gen9championsou',
      'gen9championsvgc2026regmd',
      'gen9championsvgc2026regmd',
      'gen9nationaldex',
      'gen9nationaldex',
      'gen9nationaldexdoubles',
      'gen9nationaldexdoubles',
    ])
    // @pkmn/sim has no Champions rules: live-teams-server.test.ts asks the server's validator
    // for those teams, and live-teams-gen9-champions.test.ts holds what else they must be.
    const known = PRACTICE_TEAMS.filter(({ format }) => Dex.formats.get(format).exists)
    expect(known).toHaveLength(14)
    for (const { name, format, sets } of known) {
      // The validator writes into the sets it gets: VGC sets every level to 50.
      expect(new TeamValidator(format).validateTeam(structuredClone([...sets])), name).toBeNull()
      if (format === 'gen5doublesou') continue
      expect(sets.map((set) => set.level)).toEqual(Array<number>(6).fill(100))
      expect(sets.filter((set) => set.ability === ILLUSION)).toEqual([])
    }
  })

  // Scene: the module's run of Revival Blessing (#231); no practice battle plays this team.
  it('holds a team with a Pawmot that knows Revival Blessing, valid for Gen 9 OU', () => {
    expect(new TeamValidator('gen9ou').validateTeam([...GEN9_TEAM_REVIVAL])).toBeNull()
    const pawmot = GEN9_TEAM_REVIVAL.find(({ species }) => species === 'Pawmot')
    expect(pawmot?.moves).toContain('Revival Blessing')
    const others = GEN9_TEAM_REVIVAL.filter((set) => set !== pawmot)
    expect(others).toEqual(GEN9_TEAM_A.filter(({ species }) => species !== 'Clodsire'))
  })

  it('offers Gen 5 Doubles OU with its words', () => {
    expect(PRACTICE_FORMATS).toContain('gen5doublesou')
    expect(FORMAT_LABELS.gen5doublesou).toBe('Gen 5 Doubles OU')
  })

  // Scene: the player's team shows a Zoroark and levels below 100 in a double; the foe's shows
  // what the double's menus aim at, a spread move and a Protect.
  it('holds a double’s near team with a Zoroark and two members below level 100', () => {
    const [near, far] = PRACTICE_TEAMS.filter(({ format }) => format === 'gen5doublesou')
    const sets = near?.sets ?? []
    expect(sets.map(({ species }) => species)).toContain('Zoroark')
    expect(sets.filter(({ level }) => level < 100).length).toBeGreaterThanOrEqual(2)
    const moves = (far?.sets ?? []).flatMap((set) => set.moves.map((move) => Dex.moves.get(move)))
    expect(
      moves.some(({ target }) => target === 'allAdjacentFoes' || target === 'allAdjacent'),
    ).toBe(true)
    expect(moves.some(({ id }) => id === 'protect')).toBe(true)
    for (const set of [...sets, ...(far?.sets ?? [])])
      expect(set.moves).not.toContain('Ally Switch')
  })

  // Scene: a double whose left lead's first move can go to the ally alone, as Helping Hand does
  // (#199, F1).
  it('gives the double’s left lead a first move that aims at the ally alone', () => {
    const [near] = PRACTICE_TEAMS.filter(({ format }) => format === 'gen5doublesou')
    const first = near?.sets[0]?.moves[0] ?? ''
    expect(Dex.moves.get(first).target).toBe('adjacentAlly')
  })

  it('keeps the Gen 5 teams as they were', () => {
    const species = (sets: readonly PokemonSet[]) => sets.map((set) => set.species)
    expect(PRACTICE_TEAMS.slice(0, 2).map(({ sets }) => species(sets))).toEqual([
      species(LIVE_TEAMS.p1),
      species(LIVE_TEAMS.p2),
    ])
    expect(PRACTICE_TEAMS[0]?.name).toBe(
      `${LIVE_TEAMS.p1[0]?.species ?? ''}, ${LIVE_TEAMS.p1[1]?.species ?? ''} and 4 more`,
    )
  })

  it('gives each format its own foe team: another than the player took', () => {
    const teams = packedTeams()
    const foe = (format: string, taken?: number) => foeTeam(teams, format, taken)?.team
    expect(foe('gen5ou')).toBe(teams[1]?.team)
    expect(foe('gen5ou', 0)).toBe(teams[1]?.team)
    expect(foe('gen5ou', 1)).toBe(teams[0]?.team)
    expect(foe('gen9ou')).toBe(teams[3]?.team)
    expect(foe('gen9ou', 2)).toBe(teams[3]?.team)
    expect(foe('gen9ou', 3)).toBe(teams[2]?.team)
    expect(foe('gen9ou', 0)).toBe(teams[3]?.team)
    expect(foe('gen7ou', 0)).toBeUndefined()
  })

  it('gives the double its own foe team as well', () => {
    const teams = packedTeams()
    const foe = (taken?: number) => foeTeam(teams, 'gen5doublesou', taken)?.team
    expect(foe()).toBe(teams[5]?.team)
    expect(foe(4)).toBe(teams[5]?.team)
    expect(foe(5)).toBe(teams[4]?.team)
  })

  // Scene: a Random Battle takes no team, so Showdown draws both (#258, D12).
  it('takes no team into a random format of the list', () => {
    const teams = packedTeams()
    const formats = [...RANDOM_FORMATS.emerald, ...RANDOM_FORMATS.black2]
    for (const format of formats) expect(foeTeam(teams, format)?.team).toBe('null')
    expect(foeTeam(teams, 'gen9babyrandombattle')).toBeUndefined()
  })

  it('offers the stand-in its random formats behind the sample teams', () => {
    expect(PRACTICE_RANDOM_FORMATS).toEqual([
      'gen9randombattle',
      'gen9randomdoublesbattle',
      'gen8randombattle',
      'gen5randombattle',
    ])
    expect(PRACTICE_RANDOM_FORMATS.every(playsRandom)).toBe(true)
    expect(offeredTeams()).toEqual([...packedTeams(), ...PRACTICE_RANDOM_FORMATS.map(randomTeam)])
    for (const format of PRACTICE_RANDOM_FORMATS) {
      expect(PRACTICE_FORMATS).toContain(format)
      expect(FORMAT_LABELS[format]).toMatch(/^Gen [589] Random /)
    }
  })

  it('names each team by its first two members', () => {
    const named = ([first, second]: readonly PokemonSet[]) =>
      `${String(first?.species)}, ${String(second?.species)} and 4 more`
    expect(PRACTICE_TEAMS.map(({ name }) => name)).toEqual(
      PRACTICE_TEAMS.map(({ sets }) => named(sets)),
    )
  })

  it('packs each team as Showdown takes it from /utm', () => {
    const packed = packedTeams()
    expect(packed.map(({ name }) => name)).toEqual(PRACTICE_TEAMS.map(({ name }) => name))
    for (const [at, { team }] of packed.entries()) {
      const sets = PRACTICE_TEAMS[at]?.sets ?? []
      const unpacked = Teams.unpack(team) ?? []
      expect(unpacked.map(idsOf)).toEqual(sets.map(idsOf))
    }
  })
})

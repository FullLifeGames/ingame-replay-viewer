// Whole doubles followed as the Gen 5 page follows them (#199, live-followed-testing.ts).
import type { PokemonSet } from '@pkmn/sim'
import { describe, expect, it } from 'vitest'

import { setOf } from '../../gen5/backend/live-testing'
import { REPLAY_NUMBERS } from '../../gen5/backend/replay.fixtures'
import { doublesTeam } from '../../gen5/live-double-testing'
import { FollowedDouble, type FollowedTeams } from './live-followed-testing'

const zoroark = () =>
  setOf('Zoroark', ['Night Daze', 'U-turn', 'Memento', 'Dark Pulse'], { ability: 'Illusion' })

/** Six different Pokémon, with `change` made to the player's. */
const teams =
  (change: (team: PokemonSet[]) => PokemonSet[] = (team) => team): FollowedTeams['teams'] =>
  (prng) => ({ near: change(doublesTeam(prng)), far: doublesTeam(prng) })

/** The scenes of the battles by `seeds`, played whole on each side in turn. */
function playedWhole(seeds: readonly number[], drawn: FollowedTeams['teams']): string[] {
  const scenes = seeds.flatMap((n) => {
    const near = n % 2 === 1 ? 'p1' : 'p2'
    const { follow, scenes: met } = new FollowedDouble(
      n,
      { near, teams: drawn },
      REPLAY_NUMBERS,
    ).play()
    follow.take()
    expect({ n, style: follow.replay?.style, ended: follow.ended() }).toEqual({
      ...{ n, style: 'double', ended: true },
    })
    return [...met]
  })
  return [...new Set(scenes)]
}

// Scene: the player picks in Black 2's menus, and the foe by the seed. Every choice passes the
// relay and the simulator, and the page's party is the simulator's after each turn.
describe('a whole double', () => {
  // Two seeds whose battles hold every scene of the list.
  it('plays with six different Pokémon', { timeout: 60_000 }, () => {
    expect(playedWhole([24, 1], teams()).sort()).toEqual([
      'Eject Button',
      'Red Card',
      'U-turn',
      'a fainted one beside',
      'a move the Pokémon does not know',
      'a target on the own side',
      'choice lock',
      'locked',
      'spread move',
      'trapped',
      'two faints',
      'two switches',
    ])
  })

  it('plays with a Zoroark of the player’s', { timeout: 60_000 }, () => {
    const withZoroark = teams(([lead, , ...rest]) => (lead ? [lead, zoroark(), ...rest] : []))
    expect(playedWhole([4], withZoroark)).toContain('disguise')
  })

  // Scene: a Ditto with Imposter and a Mew with Transform and Mimic stand on the player's side, in
  // place from the start or on the bench, and the menu shows what each holds at every turn.
  it('plays with a Ditto and a Mew that copy moves', { timeout: 120_000 }, () => {
    const ditto = setOf('Ditto', ['Transform'], { ability: 'Imposter', item: 'Choice Scarf' })
    const mew = setOf('Mew', ['Transform', 'Mimic', 'Psychic', 'U-turn'], {
      ability: 'Synchronize',
    })
    const leading = teams(([, , ...rest]) => [ditto, mew, ...rest])
    const benched = teams(([first, second, , , ...rest]) =>
      first && second ? [first, second, mew, ditto, ...rest] : [],
    )
    expect(playedWhole([1, 2, 3], leading)).toContain('copied moves')
    expect(playedWhole([4, 5, 6], benched)).toContain('copied moves')
  })

  // Scene: every Pokémon of the player's holds a Choice item, so each is locked by its first move.
  // The menu bars no move that Showdown offers.
  it('plays with Choice items on every member', { timeout: 120_000 }, () => {
    const items = ['Choice Scarf', 'Choice Band', 'Choice Specs']
    const locked = teams((team) =>
      team.map((one, at) => ({ ...one, item: items[at % items.length] ?? '' })),
    )
    expect(playedWhole([1, 2, 3, 4], locked)).toContain('choice lock')
  })

  it('plays with two alike', { timeout: 60_000 }, () => {
    const withTwo = teams(([first, second, third, ...rest]) =>
      first && second && third ? [second, first, { ...first, moves: third.moves }, ...rest] : [],
    )
    expect(playedWhole([4, 5], withTwo)).toContain('a fainted one beside')
  })

  // Scene: both of the player's Pokémon faint by their own Memento, and one is left for two places.
  it('plays with the last reserve in either place', { timeout: 60_000 }, () => {
    const only = (move: string) => (species: string) =>
      setOf(species, [move], { ability: 'Pressure' })
    const drawn = () => ({
      near: ['Mew', 'Starmie', 'Jirachi'].map(only('Memento')),
      far: ['Steelix', 'Blissey', 'Snorlax'].map(only('Splash')),
    })
    const scenes = playedWhole([1, 2], drawn)
    expect(scenes).toEqual(
      expect.arrayContaining(['one reserve for two places', 'a fainted one beside']),
    )
  })

  // Scene: every Pokémon of both sides knows Ally Switch as its first move, so the places swap
  // again and again; the party that the page holds is the simulator's after each update.
  it('plays with Ally Switch on every member', { timeout: 120_000 }, () => {
    const allySwitch = (team: PokemonSet[]) =>
      team.map((one) => ({ ...one, moves: ['Ally Switch', ...one.moves.slice(1)] }))
    const drawn: FollowedTeams['teams'] = (prng) => ({
      near: allySwitch(doublesTeam(prng)),
      far: allySwitch(doublesTeam(prng)),
    })
    expect(playedWhole([1, 2, 3, 4], drawn)).toContain('Ally Switch')
  })
})

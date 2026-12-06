// The practice battle's two sample teams (#178, D2): Gen 5 OU sets at level 100, so the battle has
// Team Preview and Black 2 can play it. The player picks one on the stand-in, and the random player
// takes the other. The sets are the live specs' (src/gen5/backend/live-testing.ts), with one move
// changed so that each set passes the format. That module imports src/script/, which imports
// without extensions, so plain Node loads this one through Vite's module runner.
import { Teams } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'

import { LIVE_TEAMS } from '../src/gen5/backend/live-testing.ts'

export interface PracticeTeam {
  readonly name: string
  readonly sets: readonly PokemonSet[]
}

/** Blissey cannot learn Will-O-Wisp in Gen 5 (the format's validator says so); it gets Seismic
 * Toss in its place. */
const LEARNABLE: Readonly<Record<string, string>> = { 'Will-O-Wisp': 'Seismic Toss' }

const learnable = (set: PokemonSet): PokemonSet => ({
  ...set,
  moves: set.moves.map((move) => LEARNABLE[move] ?? move),
})

/** A team's name for the stand-in's choice: its first two members, then the count of the rest. */
const nameOf = (sets: readonly PokemonSet[]): string =>
  `${sets[0]?.species ?? ''}, ${sets[1]?.species ?? ''} and ${String(sets.length - 2)} more`

export const PRACTICE_TEAMS: readonly PracticeTeam[] = [LIVE_TEAMS.p1, LIVE_TEAMS.p2].map(
  (team) => {
    const sets = team.map(learnable)
    return { name: nameOf(sets), sets }
  },
)

/** A team in Showdown's packed form, as `/utm` takes it, with its name. */
export interface PackedTeam {
  readonly name: string
  readonly team: string
}

/** Each team in Showdown's packed form. */
export function packedTeams(): PackedTeam[] {
  return PRACTICE_TEAMS.map(({ name, sets }) => ({ name, team: Teams.pack([...sets]) }))
}

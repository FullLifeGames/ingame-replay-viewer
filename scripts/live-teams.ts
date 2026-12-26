// The practice battle's sample teams (#178, D2, #194, #199): two of Gen 5 OU at level 100, so the
// battle has Team Preview and Black 2 can play it, two of Gen 9 OU for Emerald (live-teams-gen9.ts),
// two of Gen 5 Doubles OU (live-teams-doubles.ts), two each of Gen 9 Doubles OU and VGC
// (live-teams-gen9-doubles.ts), two each of Champions OU and VGC (live-teams-gen9-champions.ts) and
// two each of National Dex and National Dex Doubles (live-teams-gen9-natdex.ts).
// A new team goes at the end: the runs name teams by their place.
// The player picks one on the stand-in, and the random player takes the other of its format. The
// sets are the live specs' (src/gen5/backend/live-testing.ts), with one move changed so that each
// set passes the format. That module imports src/script/, which imports without extensions, so
// plain Node loads this one through Vite's module runner.
import { Teams } from '@pkmn/sim'
import type { PokemonSet } from '@pkmn/sim'

import { LIVE_TEAMS } from '../src/gen5/backend/live-testing.ts'
import { playsRandom } from '../src/live/random-formats.ts'
import {
  DOUBLES_FORMAT,
  PRACTICE_FORMAT,
  PRACTICE_RANDOM_FORMATS,
} from '../src/web/practice/live-names.ts'
import { DOUBLES_FAR, DOUBLES_NEAR } from './live-teams-doubles.ts'
import {
  CHAMPIONS_OU_FAR,
  CHAMPIONS_OU_NEAR,
  CHAMPIONS_VGC_FAR,
  CHAMPIONS_VGC_NEAR,
} from './live-teams-gen9-champions.ts'
import {
  GEN9_DOUBLES_FAR,
  GEN9_DOUBLES_NEAR,
  GEN9_VGC_FAR,
  GEN9_VGC_NEAR,
} from './live-teams-gen9-doubles.ts'
import {
  NATDEX_DOUBLES_FAR,
  NATDEX_DOUBLES_NEAR,
  NATDEX_FAR,
  NATDEX_NEAR,
} from './live-teams-gen9-natdex.ts'
import { GEN9_TEAM_A, GEN9_TEAM_B } from './live-teams-gen9.ts'

export interface PracticeTeam {
  readonly name: string
  /** The format the team is valid in and the battle is played in. */
  readonly format: string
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

const teamOf = (format: string, sets: readonly PokemonSet[]): PracticeTeam => ({
  name: nameOf(sets),
  format,
  sets,
})

export const PRACTICE_TEAMS: readonly PracticeTeam[] = [
  ...[LIVE_TEAMS.p1, LIVE_TEAMS.p2].map((team) => teamOf(PRACTICE_FORMAT, team.map(learnable))),
  teamOf('gen9ou', GEN9_TEAM_A),
  teamOf('gen9ou', GEN9_TEAM_B),
  teamOf(DOUBLES_FORMAT, DOUBLES_NEAR),
  teamOf(DOUBLES_FORMAT, DOUBLES_FAR),
  teamOf('gen9doublesou', GEN9_DOUBLES_NEAR),
  teamOf('gen9doublesou', GEN9_DOUBLES_FAR),
  teamOf('gen9vgc2025regi', GEN9_VGC_NEAR),
  teamOf('gen9vgc2025regi', GEN9_VGC_FAR),
  teamOf('gen9championsou', CHAMPIONS_OU_NEAR),
  teamOf('gen9championsou', CHAMPIONS_OU_FAR),
  teamOf('gen9championsvgc2026regmd', CHAMPIONS_VGC_NEAR),
  teamOf('gen9championsvgc2026regmd', CHAMPIONS_VGC_FAR),
  teamOf('gen9nationaldex', NATDEX_NEAR),
  teamOf('gen9nationaldex', NATDEX_FAR),
  teamOf('gen9nationaldexdoubles', NATDEX_DOUBLES_NEAR),
  teamOf('gen9nationaldexdoubles', NATDEX_DOUBLES_FAR),
]

/** A team in Showdown's packed form, as `/utm` takes it, with its name. */
export interface PackedTeam {
  readonly name: string
  readonly format: string
  readonly team: string
}

/** Each team in Showdown's packed form. */
export function packedTeams(): PackedTeam[] {
  return PRACTICE_TEAMS.map(({ name, format, sets }) => ({
    name,
    format,
    team: Teams.pack([...sets]),
  }))
}

/** A random format's entry, where a team would stand: `/utm null`, and Showdown draws one. */
export const randomTeam = (format: string): PackedTeam => ({
  name: 'Random team',
  format,
  team: 'null',
})

/** What the stand-in offers: each sample team at its place, then its random formats. */
export const offeredTeams = (): PackedTeam[] => [
  ...packedTeams(),
  ...PRACTICE_RANDOM_FORMATS.map(randomTeam),
]

/**
 * The team the random player takes into a challenge of `format`: another of the format than the
 * one the player took (`taken`, a place in `teams`), the format's second team until the player
 * picks, or when the player took a team of another format. No team for a random format of the
 * list, and none at all, which declines the challenge, for another format without a sample team.
 */
export function foeTeam(
  teams: readonly PackedTeam[],
  format: string,
  taken?: number,
): PackedTeam | undefined {
  if (playsRandom(format)) return randomTeam(format)
  const own = teams.filter((team) => team.format === format)
  const took = taken === undefined ? undefined : teams[taken]
  if (took !== undefined && own.includes(took)) return own.find((team) => team !== took) ?? own[0]
  return own[1] ?? own[0]
}

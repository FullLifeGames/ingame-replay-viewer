// The near side of the battle of a setup in the module's live run (wasm-live-battle.ts): the
// singles' or the doubles' picks, with the gimmicks where the setup counts them (#252).
import { Dex } from '@pkmn/sim'

import type { NearSide, Setup } from './wasm-live-battle.ts'
import { DoubleSide, LastPlaceSide } from './wasm-live-doubles.ts'
import { GimmickDoubles, GimmickSingles } from './wasm-live-gimmicks.ts'
import { SinglesSide } from './wasm-live-singles.ts'

export const isDoubles = (format: string): boolean => Dex.formats.get(format).gameType === 'doubles'

/** The near side of the battle of `setup`. `party` is the species of each party slot where no Team
 * Preview orders the team (#258). */
export function nearSide(
  { teams, format = 'gen9ou', revival, gimmicks, leftEmpty }: Setup,
  random: () => number,
  party?: readonly string[],
): NearSide {
  const species = party ?? teams.p1.map((set) => set.species)
  if (leftEmpty) return new LastPlaceSide(random)
  if (isDoubles(format)) {
    return gimmicks ? new GimmickDoubles(gimmicks, random) : new DoubleSide(random)
  }
  if (gimmicks) return new GimmickSingles(gimmicks, species, random)
  return new SinglesSide(species, random, revival === true)
}

// The battle background of a replay in Black 2 (#144). The set is a list of zones of the game by
// pokebw2's file names (res/field/zones/), each standing for the background a battle there shows;
// scripts/gen5-bw2-backgrounds.ts reads each one's numbers into build/gen5/bw2.json. A replay
// takes the zone at the CRC-32 of its ID modulo the set's size, so the page and the run script
// give one replay the same background every time, with no state.
import { crc32 } from '../patch/crc32.ts'
import type { BackgroundNumbers } from './bw2-numbers.ts'

/** The set, in the order the rule counts: a route, a city, a forest, a cave, rocky ground, the
 * sea, the desert and the Champion's room. A change of the size or the order moves every
 * replay's background. The zones stand here by name: the @pkmn libraries hold no zones, the set
 * is the look #144 chose, and the generator checks each name against pokebw2. */
export const BACKGROUND_ZONES: readonly [string, ...string[]] = [
  'route_19',
  'castelia_city',
  'lostlorn_forest',
  'clay_tunnel',
  'giant_chasm',
  'undella_bay',
  'desert_resort',
  'pokemon_league_9',
]

/** The hour a lit background takes its zone's light at: noon, ours (#144, plan D2). */
export const BACKGROUND_HOUR = 12

/** The zone of the set whose background the replay of `id` plays on: the CRC-32 of the ID's
 * UTF-8 modulo the set's size. */
export function backgroundOf(id: string): string {
  const at = crc32(new TextEncoder().encode(id)) % BACKGROUND_ZONES.length
  return BACKGROUND_ZONES[at] as string
}

/** The numbers of `zone`'s background; throws when the numbers lack the zone. */
export function backgroundValues(
  backgrounds: Readonly<Record<string, BackgroundNumbers>>,
  zone: string,
): BackgroundNumbers {
  const values = backgrounds[zone]
  if (values === undefined) throw new Error(`the numbers list no background ${zone}`)
  return values
}

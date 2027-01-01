// The hand turns of the pictures' run (#273, gen5-scenery-pose.ts with --pose hand): what no test
// replay holds at one menu, in a Gen 5 single with teams of its own and invented trainer names
// (gen5-moment-hits.ts' `handLog`). Turn 1: Starmie's Rain Dance, and Dragonite's Substitute.
// Turn 2: Starmie's Substitute, and Dragonite flies up. Turn 3: Fly breaks Starmie's doll. So the
// turns end in the rain with a doll on the near side, with one on the far side and the near
// Pokémon in the air, and with the near doll back.
import { handStart } from './gen5-moment-hits.ts'

const RAIN = ['|', '|-weather|RainDance|[upkeep]', '|upkeep'] as const

/** The start and the hand turns, in the order Showdown writes their lines. */
export const POSE_TURNS: readonly string[] = [
  ...handStart(
    { name: 'Mara', avatar: 'lass', team: ['Dragonite, M', 'Scizor, M'] },
    { name: 'Viktor', avatar: 'veteran', team: ['Starmie', 'Weavile, F'] },
  ),
  '|turn|1',
  '|move|p2a: Starmie|Rain Dance|p2a: Starmie',
  '|-weather|RainDance',
  '|move|p1a: Dragonite|Substitute|p1a: Dragonite',
  '|-start|p1a: Dragonite|Substitute',
  '|-damage|p1a: Dragonite|75/100',
  ...RAIN,
  '|turn|2',
  '|move|p2a: Starmie|Substitute|p2a: Starmie',
  '|-start|p2a: Starmie|Substitute',
  '|-damage|p2a: Starmie|75/100',
  '|move|p1a: Dragonite|Fly||[still]',
  '|-prepare|p1a: Dragonite|Fly',
  ...RAIN,
  '|turn|3',
  '|move|p1a: Dragonite|Fly|p2a: Starmie|[from] lockedmove',
  '|-end|p2a: Starmie|Substitute',
  ...RAIN,
]

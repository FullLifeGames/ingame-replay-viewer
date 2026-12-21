// The statuses scene of the moment script (#224): the statuses that an ability gives, in a double
// with teams of its own and invented trainer names, whose start the turns write
// (gen5-moment-hits.ts' `handLog`); --replay gives the background alone, and --battle double names
// the style. The turns are a battle of @pkmn/sim in the Gen 5 custom double, played by a script
// with each ability's chance set and kept as the simulator logs it, with the HP in whole percent.
// The moves of the Pokémon that only wait their turn are left out, with the HP Volcarona's lines
// would have gained back by one of them.
// Turn 1: Conkeldurr's Drain Punch meets Volcarona's Flame Body. Turn 2: Infernape's Close Combat
// meets Ampharos' Static. Turn 3: Cinccino's Return meets Static, and its Lum Berry cures it.
// Turn 4: Muk's Poison Jab poisons Volcarona by Poison Touch. Turn 5: Rotom's Will-O-Wisp burns
// Umbreon, whose Synchronize burns Rotom. Turn 6: Heatran's Toxic poisons Mew, whose Synchronize
// cannot poison a Steel type. Turn 7: Cinccino's Tail Slap into Volcarona burns it between two
// hits. Turn 8: Scizor's U-turn hits its ally Amoonguss, whose Effect Spore paralyzes it.
import { handStart } from './gen5-moment-hits.ts'

/** Each side's team as Showdown's details, the two leads first. */
export const STATUSES_TEAMS = {
  p1: ['Conkeldurr, M', 'Infernape, M', 'Cinccino, F', 'Muk, M', 'Rotom-Wash', 'Heatran, F'],
  p2: ['Volcarona, F', 'Ampharos, F', 'Umbreon, M', 'Mew', 'Scizor, M', 'Amoonguss, M'],
} as const

/** The scene's start and hand turns, in the order Showdown writes their lines. */
export const STATUSES_TURNS: readonly string[] = [
  ...handStart(
    { name: 'Ines', avatar: 'lass', team: STATUSES_TEAMS.p1 },
    { name: 'Oskar', avatar: 'veteran', team: STATUSES_TEAMS.p2 },
    2,
  ),
  '|turn|1',
  '|',
  '|move|p1a: Conkeldurr|Drain Punch|p2a: Volcarona',
  '|-resisted|p2a: Volcarona',
  '|-damage|p2a: Volcarona|89/100',
  '|-status|p1a: Conkeldurr|brn|[from] ability: Flame Body|[of] p2a: Volcarona',
  '|',
  '|-damage|p1a: Conkeldurr|88/100 brn|[from] brn',
  '|upkeep',
  '|turn|2',
  '|',
  '|switch|p1a: Cinccino|Cinccino, F|100/100',
  '|move|p1b: Infernape|Close Combat|p2b: Ampharos',
  '|-damage|p2b: Ampharos|82/100',
  '|-unboost|p1b: Infernape|def|1',
  '|-unboost|p1b: Infernape|spd|1',
  '|-status|p1b: Infernape|par|[from] ability: Static|[of] p2b: Ampharos',
  '|',
  '|upkeep',
  '|turn|3',
  '|',
  '|switch|p1b: Muk|Muk, M|100/100',
  '|move|p1a: Cinccino|Return|p2b: Ampharos',
  '|-damage|p2b: Ampharos|78/100',
  '|-status|p1a: Cinccino|par|[from] ability: Static|[of] p2b: Ampharos',
  '|-enditem|p1a: Cinccino|Lum Berry|[eat]',
  '|-curestatus|p1a: Cinccino|par|[msg]',
  '|',
  '|upkeep',
  '|turn|4',
  '|',
  '|switch|p1a: Rotom|Rotom-Wash|100/100',
  '|move|p1b: Muk|Poison Jab|p2a: Volcarona',
  '|-damage|p2a: Volcarona|73/100',
  '|-status|p2a: Volcarona|psn|[from] ability: Poison Touch|[of] p1b: Muk',
  '|',
  '|-damage|p2a: Volcarona|61/100 psn|[from] psn',
  '|upkeep',
  '|turn|5',
  '|',
  '|switch|p2b: Umbreon|Umbreon, M|100/100',
  '|switch|p1b: Heatran|Heatran, F|100/100',
  '|move|p1a: Rotom|Will-O-Wisp|p2b: Umbreon',
  '|-status|p2b: Umbreon|brn',
  '|-activate|p2b: Umbreon|ability: Synchronize',
  '|-status|p1a: Rotom|brn',
  '|',
  '|-damage|p2a: Volcarona|48/100 psn|[from] psn',
  '|-damage|p2b: Umbreon|88/100 brn|[from] brn',
  '|-damage|p1a: Rotom|88/100 brn|[from] brn',
  '|upkeep',
  '|turn|6',
  '|',
  '|switch|p2b: Mew|Mew|100/100',
  '|switch|p1a: Cinccino|Cinccino, F|100/100',
  '|move|p1b: Heatran|Toxic|p2b: Mew',
  '|-status|p2b: Mew|tox',
  '|-activate|p2b: Mew|ability: Synchronize',
  '|-immune|p1b: Heatran',
  '|',
  '|-damage|p2a: Volcarona|36/100 psn|[from] psn',
  '|-damage|p2b: Mew|94/100 tox|[from] psn',
  '|upkeep',
  '|turn|7',
  '|',
  '|switch|p2b: Scizor|Scizor, M|100/100',
  '|move|p1a: Cinccino|Tail Slap|p2a: Volcarona',
  '|-damage|p2a: Volcarona|29/100 psn',
  '|-status|p1a: Cinccino|brn|[from] ability: Flame Body|[of] p2a: Volcarona',
  '|-damage|p2a: Volcarona|25/100 psn',
  '|-hitcount|p2a: Volcarona|2',
  '|',
  '|-damage|p2a: Volcarona|13/100 psn|[from] psn',
  '|-damage|p1a: Cinccino|88/100 brn|[from] brn',
  '|upkeep',
  '|turn|8',
  '|',
  '|switch|p2a: Amoonguss|Amoonguss, M|100/100',
  '|move|p2b: Scizor|U-turn|p2a: Amoonguss',
  '|-damage|p2a: Amoonguss|66/100',
  '|-status|p2b: Scizor|par|[from] ability: Effect Spore|[of] p2a: Amoonguss',
  '|',
  '|switch|p2b: Ampharos|Ampharos, F|78/100|[from] U-turn',
  '|',
  '|-damage|p1a: Cinccino|76/100 brn|[from] brn',
  '|upkeep',
]

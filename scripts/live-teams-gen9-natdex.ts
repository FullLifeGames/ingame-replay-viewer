// The practice battle's National Dex teams (#252): invented sets of ours at level 100, valid for
// Gen 9 National Dex and National Dex Doubles in the pinned server's validator and in @pkmn/sim's.
// They hold what a turn can switch on beside Terastallization, which only the double's format
// allows: a Mega Stone, a type crystal on an attacker, a crystal behind a status Z-Move and a
// species' own crystal. No set has Illusion, Regenerator or Natural Cure, as in the Gen 9 teams.
// Ultranecrozium Z needs Necrozma, which National Dex bans, so `withUltra` puts it into a team for
// the module's runs, whose format allows it by a custom rule.
import type { PokemonSet } from '@pkmn/sim'

import { gen9Set } from './live-teams-gen9.ts'

type Build = Parameters<typeof gen9Set>[1]

const PHYSICAL = { hp: 4, atk: 252, spe: 252 }
const SPECIAL = { hp: 4, spa: 252, spe: 252 }
const BULKY = { hp: 252, def: 128, spd: 128 }

const set = (
  species: string,
  { kit, moves }: Pick<Build, 'kit' | 'moves'>,
  [evs, teraType]: Build['spread'],
): PokemonSet => gen9Set(species, { kit, spread: [evs, teraType], moves })

/** The player's single team. */
export const NATDEX_NEAR: readonly PokemonSet[] = [
  set(
    'Charizard',
    {
      kit: ['Blaze', 'Charizardite X', 'Jolly'],
      moves: ['Flare Blitz', 'Dragon Claw', 'Dragon Dance', 'Roost'],
    },
    [PHYSICAL, 'Fire'],
  ),
  set(
    'Garchomp',
    {
      kit: ['Rough Skin', 'Groundium Z', 'Jolly'],
      moves: ['Earthquake', 'Dragon Claw', 'Stone Edge', 'Swords Dance'],
    },
    [PHYSICAL, 'Ground'],
  ),
  set(
    'Clefable',
    {
      kit: ['Unaware', 'Fairium Z', 'Bold'],
      moves: ['Moonlight', 'Moonblast', 'Calm Mind', 'Thunder Wave'],
    },
    [BULKY, 'Fairy'],
  ),
  set(
    'Kommo-o',
    {
      kit: ['Bulletproof', 'Kommonium Z', 'Naive'],
      moves: ['Clanging Scales', 'Drain Punch', 'Poison Jab', 'Dragon Dance'],
    },
    [PHYSICAL, 'Steel'],
  ),
  set(
    'Corviknight',
    {
      kit: ['Pressure', 'Leftovers', 'Impish'],
      moves: ['Brave Bird', 'Roost', 'U-turn', 'Iron Defense'],
    },
    [BULKY, 'Water'],
  ),
  set(
    'Rotom-Wash',
    {
      kit: ['Levitate', 'Choice Scarf', 'Timid'],
      moves: ['Hydro Pump', 'Thunderbolt', 'Volt Switch', 'Trick'],
    },
    [SPECIAL, 'Water'],
  ),
]

/** The random player's single team. */
export const NATDEX_FAR: readonly PokemonSet[] = [
  set(
    'Aerodactyl',
    {
      kit: ['Pressure', 'Aerodactylite', 'Jolly'],
      moves: ['Rock Slide', 'Dual Wingbeat', 'Earthquake', 'Protect'],
    },
    [PHYSICAL, 'Rock'],
  ),
  set(
    'Mimikyu',
    {
      kit: ['Disguise', 'Mimikium Z', 'Jolly'],
      moves: ['Play Rough', 'Shadow Claw', 'Swords Dance', 'Shadow Sneak'],
    },
    [PHYSICAL, 'Fairy'],
  ),
  set(
    'Gyarados',
    {
      kit: ['Intimidate', 'Waterium Z', 'Jolly'],
      moves: ['Waterfall', 'Ice Fang', 'Dragon Dance', 'Earthquake'],
    },
    [PHYSICAL, 'Water'],
  ),
  set(
    'Tyranitar',
    {
      kit: ['Sand Stream', 'Leftovers', 'Adamant'],
      moves: ['Stone Edge', 'Crunch', 'Earthquake', 'Stealth Rock'],
    },
    [PHYSICAL, 'Rock'],
  ),
  set(
    'Scizor',
    {
      kit: ['Technician', 'Sitrus Berry', 'Adamant'],
      moves: ['Bullet Punch', 'U-turn', 'Swords Dance', 'Roost'],
    },
    [PHYSICAL, 'Steel'],
  ),
  set(
    'Hydreigon',
    {
      kit: ['Levitate', 'Choice Specs', 'Timid'],
      moves: ['Dark Pulse', 'Draco Meteor', 'Flamethrower', 'U-turn'],
    },
    [SPECIAL, 'Dark'],
  ),
]

/** The player's double team: the Incineroar is the one that can terastallize. */
export const NATDEX_DOUBLES_NEAR: readonly PokemonSet[] = [
  set(
    'Charizard',
    {
      kit: ['Blaze', 'Charizardite Y', 'Timid'],
      moves: ['Heat Wave', 'Air Slash', 'Solar Beam', 'Protect'],
    },
    [SPECIAL, 'Fire'],
  ),
  set(
    'Garchomp',
    {
      kit: ['Rough Skin', 'Groundium Z', 'Jolly'],
      moves: ['Earthquake', 'Rock Slide', 'Dragon Claw', 'Protect'],
    },
    [PHYSICAL, 'Ground'],
  ),
  set(
    'Clefable',
    {
      kit: ['Unaware', 'Fairium Z', 'Bold'],
      moves: ['Moonlight', 'Moonblast', 'Follow Me', 'Protect'],
    },
    [BULKY, 'Fairy'],
  ),
  set(
    'Incineroar',
    {
      kit: ['Intimidate', 'Sitrus Berry', 'Careful'],
      moves: ['Fake Out', 'Flare Blitz', 'Darkest Lariat', 'Parting Shot'],
    },
    [BULKY, 'Water'],
  ),
  set(
    'Kommo-o',
    {
      kit: ['Bulletproof', 'Kommonium Z', 'Naive'],
      moves: ['Clanging Scales', 'Drain Punch', 'Poison Jab', 'Protect'],
    },
    [PHYSICAL, 'Steel'],
  ),
  set(
    'Rotom-Wash',
    {
      kit: ['Levitate', 'Leftovers', 'Calm'],
      moves: ['Hydro Pump', 'Thunderbolt', 'Will-O-Wisp', 'Protect'],
    },
    [BULKY, 'Water'],
  ),
]

/** The random player's double team. */
export const NATDEX_DOUBLES_FAR: readonly PokemonSet[] = [
  set(
    'Venusaur',
    {
      kit: ['Chlorophyll', 'Venusaurite', 'Modest'],
      moves: ['Giga Drain', 'Sludge Bomb', 'Sleep Powder', 'Protect'],
    },
    [SPECIAL, 'Grass'],
  ),
  set(
    'Arcanine',
    {
      kit: ['Intimidate', 'Firium Z', 'Adamant'],
      moves: ['Flare Blitz', 'Extreme Speed', 'Wild Charge', 'Protect'],
    },
    [PHYSICAL, 'Normal'],
  ),
  set(
    'Tyranitar',
    {
      kit: ['Sand Stream', 'Sitrus Berry', 'Adamant'],
      moves: ['Rock Slide', 'Crunch', 'Earthquake', 'Protect'],
    },
    [PHYSICAL, 'Flying'],
  ),
  set(
    'Pelipper',
    {
      kit: ['Drizzle', 'Focus Sash', 'Modest'],
      moves: ['Weather Ball', 'Hurricane', 'Tailwind', 'Protect'],
    },
    [SPECIAL, 'Water'],
  ),
  set(
    'Sylveon',
    {
      kit: ['Pixilate', 'Leftovers', 'Modest'],
      moves: ['Hyper Voice', 'Calm Mind', 'Quick Attack', 'Protect'],
    },
    [SPECIAL, 'Fairy'],
  ),
  set(
    'Milotic',
    {
      kit: ['Competitive', 'Mystic Water', 'Calm'],
      moves: ['Muddy Water', 'Ice Beam', 'Recover', 'Protect'],
    },
    [BULKY, 'Water'],
  ),
]

/** The holder of Ultranecrozium Z, which can Ultra Burst. */
export const NATDEX_ULTRA: PokemonSet = set(
  'Necrozma-Dusk-Mane',
  {
    kit: ['Prism Armor', 'Ultranecrozium Z', 'Jolly'],
    moves: ['Sunsteel Strike', 'Photon Geyser', 'Morning Sun', 'Protect'],
  },
  [PHYSICAL, 'Steel'],
)

/** The custom rule that lets a team bring it, in the request form of a format. */
export const ULTRA_RULE = '@@@+Necrozma-Dusk-Mane'

/** A team with Necrozma in its last place. */
export const withUltra = (team: readonly PokemonSet[]): PokemonSet[] => team.with(-1, NATDEX_ULTRA)

// The practice battle's Champions OU and VGC teams (#252): invented sets of ours at level 50, with
// Champions' stat points in the EVs' place, valid in the pinned Showdown server's validator. The
// pinned @pkmn/sim has no Champions rules. Each team holds a Mega Stone, no Illusion, and neither
// Regenerator nor Natural Cure, as the Gen 9 teams do. A VGC team has a move that hits both foes
// and one that hits the ally too.
import type { PokemonSet } from '@pkmn/sim'

import { gen9Set } from './live-teams-gen9.ts'

type Build = Parameters<typeof gen9Set>[1]

/** A set at level 50. Champions has no Terastallization, so the Tera type is the empty one. */
const championsSet = (
  species: string,
  { kit, stats, moves }: Pick<Build, 'kit' | 'moves'> & { stats: Build['spread'][0] },
): PokemonSet => ({ ...gen9Set(species, { kit, spread: [stats, ''], moves }), level: 50 })

const PHYSICAL = { hp: 2, atk: 32, spe: 32 }
const SPECIAL = { hp: 2, spa: 32, spe: 32 }
const BULKY = { hp: 32, def: 17, spd: 17 }

/** The player's OU team, with a Charizard that can Mega Evolve. */
export const CHAMPIONS_OU_NEAR: readonly PokemonSet[] = [
  championsSet('Charizard', {
    kit: ['Blaze', 'Charizardite X', 'Jolly'],
    stats: PHYSICAL,
    moves: ['Flare Blitz', 'Dragon Claw', 'Dragon Dance', 'Roost'],
  }),
  championsSet('Garchomp', {
    kit: ['Rough Skin', 'Focus Sash', 'Jolly'],
    stats: PHYSICAL,
    moves: ['Earthquake', 'Dragon Claw', 'Stealth Rock', 'Rock Slide'],
  }),
  championsSet('Corviknight', {
    kit: ['Pressure', 'Leftovers', 'Impish'],
    stats: BULKY,
    moves: ['Brave Bird', 'Roost', 'U-turn', 'Iron Defense'],
  }),
  championsSet('Gardevoir', {
    kit: ['Trace', 'Choice Scarf', 'Timid'],
    stats: SPECIAL,
    moves: ['Moonblast', 'Psychic', 'Thunderbolt', 'Trick'],
  }),
  championsSet('Snorlax', {
    kit: ['Thick Fat', 'Sitrus Berry', 'Careful'],
    stats: BULKY,
    moves: ['Body Slam', 'Crunch', 'Curse', 'Rest'],
  }),
  championsSet('Rotom-Wash', {
    kit: ['Levitate', 'Lum Berry', 'Modest'],
    stats: SPECIAL,
    moves: ['Hydro Pump', 'Thunderbolt', 'Volt Switch', 'Will-O-Wisp'],
  }),
]

/** The random player's OU team, with an Aerodactyl that can Mega Evolve. */
export const CHAMPIONS_OU_FAR: readonly PokemonSet[] = [
  championsSet('Aerodactyl', {
    kit: ['Pressure', 'Aerodactylite', 'Jolly'],
    stats: PHYSICAL,
    moves: ['Rock Slide', 'Dual Wingbeat', 'Earthquake', 'Protect'],
  }),
  championsSet('Tyranitar', {
    kit: ['Sand Stream', 'Leftovers', 'Adamant'],
    stats: PHYSICAL,
    moves: ['Stone Edge', 'Crunch', 'Earthquake', 'Stealth Rock'],
  }),
  championsSet('Scizor', {
    kit: ['Technician', 'Sitrus Berry', 'Adamant'],
    stats: PHYSICAL,
    moves: ['Bullet Punch', 'U-turn', 'Swords Dance', 'Roost'],
  }),
  championsSet('Gyarados', {
    kit: ['Intimidate', 'Lum Berry', 'Jolly'],
    stats: PHYSICAL,
    moves: ['Waterfall', 'Ice Fang', 'Dragon Dance', 'Earthquake'],
  }),
  championsSet('Clefable', {
    kit: ['Unaware', 'Focus Sash', 'Bold'],
    stats: BULKY,
    moves: ['Moonblast', 'Moonlight', 'Thunder Wave', 'Calm Mind'],
  }),
  championsSet('Hydreigon', {
    kit: ['Levitate', 'Choice Scarf', 'Timid'],
    stats: SPECIAL,
    moves: ['Dark Pulse', 'Draco Meteor', 'Flamethrower', 'U-turn'],
  }),
]

/** The player's VGC team of six, four of which come to the battle. */
export const CHAMPIONS_VGC_NEAR: readonly PokemonSet[] = [
  championsSet('Charizard', {
    kit: ['Blaze', 'Charizardite Y', 'Timid'],
    stats: SPECIAL,
    moves: ['Heat Wave', 'Solar Beam', 'Air Slash', 'Protect'],
  }),
  championsSet('Garchomp', {
    kit: ['Rough Skin', 'Focus Sash', 'Jolly'],
    stats: PHYSICAL,
    moves: ['Earthquake', 'Rock Slide', 'Dragon Claw', 'Protect'],
  }),
  championsSet('Incineroar', {
    kit: ['Intimidate', 'Sitrus Berry', 'Careful'],
    stats: BULKY,
    moves: ['Fake Out', 'Parting Shot', 'Darkest Lariat', 'Flare Blitz'],
  }),
  championsSet('Clefable', {
    kit: ['Unaware', 'Leftovers', 'Bold'],
    stats: BULKY,
    moves: ['Follow Me', 'Helping Hand', 'Moonblast', 'Protect'],
  }),
  championsSet('Gardevoir', {
    kit: ['Trace', 'Choice Scarf', 'Timid'],
    stats: SPECIAL,
    moves: ['Dazzling Gleam', 'Psychic', 'Moonblast', 'Thunderbolt'],
  }),
  championsSet('Kingambit', {
    kit: ['Defiant', 'Black Glasses', 'Adamant'],
    stats: PHYSICAL,
    moves: ['Kowtow Cleave', 'Sucker Punch', 'Iron Head', 'Protect'],
  }),
]

/** The random player's VGC team. */
export const CHAMPIONS_VGC_FAR: readonly PokemonSet[] = [
  championsSet('Venusaur', {
    kit: ['Chlorophyll', 'Venusaurite', 'Modest'],
    stats: SPECIAL,
    moves: ['Giga Drain', 'Sludge Bomb', 'Sleep Powder', 'Protect'],
  }),
  championsSet('Tyranitar', {
    kit: ['Sand Stream', 'Sitrus Berry', 'Adamant'],
    stats: PHYSICAL,
    moves: ['Rock Slide', 'Crunch', 'Earthquake', 'Protect'],
  }),
  championsSet('Pelipper', {
    kit: ['Drizzle', 'Focus Sash', 'Modest'],
    stats: SPECIAL,
    moves: ['Weather Ball', 'Hurricane', 'Tailwind', 'Protect'],
  }),
  championsSet('Sylveon', {
    kit: ['Pixilate', 'Leftovers', 'Modest'],
    stats: SPECIAL,
    moves: ['Hyper Voice', 'Calm Mind', 'Quick Attack', 'Protect'],
  }),
  championsSet('Arcanine', {
    kit: ['Intimidate', 'Lum Berry', 'Careful'],
    stats: BULKY,
    moves: ['Flare Blitz', 'Extreme Speed', 'Snarl', 'Will-O-Wisp'],
  }),
  championsSet('Milotic', {
    kit: ['Competitive', 'Mystic Water', 'Calm'],
    stats: BULKY,
    moves: ['Muddy Water', 'Ice Beam', 'Recover', 'Protect'],
  }),
]

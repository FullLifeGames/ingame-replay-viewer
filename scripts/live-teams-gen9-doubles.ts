// The practice battle's Gen 9 Doubles OU and VGC 2025 Reg I teams (#251): invented sets of ours,
// valid in Showdown's validator and in @pkmn/sim's. The module's run of whole doubles plays them
// too, so they hold no Illusion, and neither Regenerator nor Natural Cure (they change a benched
// Pokémon with no log line). The player's teams hold what the runs press: an ally move, Follow Me,
// Fake Out, Ally Switch, a pivot, moves that hit both foes or the ally too, and a Choice item,
// which gives a pick the game refuses. VGC forbids two of one item.
import type { PokemonSet } from '@pkmn/sim'

import { gen9Set } from './live-teams-gen9.ts'

const NO_ATTACK = { atk: 0 }

/** The player's Doubles OU team: Incineroar and Clefable lead. */
export const GEN9_DOUBLES_NEAR: readonly PokemonSet[] = [
  gen9Set('Incineroar', {
    kit: ['Intimidate', 'Safety Goggles', 'Careful'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Grass'],
    moves: ['Fake Out', 'Parting Shot', 'Knock Off', 'Flare Blitz'],
  }),
  gen9Set('Clefable', {
    kit: ['Unaware', 'Leftovers', 'Bold'],
    spread: [{ hp: 252, def: 252, spd: 4 }, 'Fire'],
    moves: ['Follow Me', 'Helping Hand', 'Moonblast', 'Protect'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Garchomp', {
    kit: ['Rough Skin', 'Choice Scarf', 'Jolly'],
    spread: [{ hp: 4, atk: 252, spe: 252 }, 'Steel'],
    moves: ['Earthquake', 'Dragon Claw', 'Rock Slide', 'Stomping Tantrum'],
  }),
  gen9Set('Cresselia', {
    kit: ['Levitate', 'Sitrus Berry', 'Calm'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Poison'],
    moves: ['Ally Switch', 'Helping Hand', 'Icy Wind', 'Psychic'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Rillaboom', {
    kit: ['Grassy Surge', 'Miracle Seed', 'Adamant'],
    spread: [{ hp: 252, atk: 252, spd: 4 }, 'Grass'],
    moves: ['Fake Out', 'Grassy Glide', 'Wood Hammer', 'U-turn'],
  }),
  gen9Set('Rotom-Wash', {
    kit: ['Levitate', 'Leftovers', 'Modest'],
    spread: [{ hp: 252, spa: 252, spd: 4 }, 'Electric'],
    moves: ['Thunderbolt', 'Hydro Pump', 'Volt Switch', 'Protect'],
    ivs: NO_ATTACK,
  }),
]

/** The random player's Doubles OU team: Kingambit and Tornadus lead. */
export const GEN9_DOUBLES_FAR: readonly PokemonSet[] = [
  gen9Set('Kingambit', {
    kit: ['Defiant', 'Black Glasses', 'Adamant'],
    spread: [{ hp: 252, atk: 252, spd: 4 }, 'Dark'],
    moves: ['Kowtow Cleave', 'Sucker Punch', 'Iron Head', 'Protect'],
  }),
  gen9Set('Tornadus', {
    kit: ['Prankster', 'Covert Cloak', 'Timid'],
    spread: [{ hp: 4, spa: 252, spe: 252 }, 'Ghost'],
    moves: ['Bleakwind Storm', 'Tailwind', 'Taunt', 'Protect'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Gholdengo', {
    kit: ['Good as Gold', 'Life Orb', 'Modest'],
    spread: [{ hp: 252, spa: 252, spd: 4 }, 'Flying'],
    moves: ['Make It Rain', 'Shadow Ball', 'Nasty Plot', 'Protect'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Arcanine', {
    kit: ['Intimidate', 'Sitrus Berry', 'Careful'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Water'],
    moves: ['Flare Blitz', 'Extreme Speed', 'Snarl', 'Will-O-Wisp'],
  }),
  gen9Set('Gastrodon', {
    kit: ['Storm Drain', 'Leftovers', 'Calm'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Grass'],
    moves: ['Earth Power', 'Muddy Water', 'Recover', 'Protect'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Iron Hands', {
    kit: ['Quark Drive', 'Assault Vest', 'Adamant'],
    spread: [{ hp: 252, atk: 252, spd: 4 }, 'Bug'],
    moves: ['Fake Out', 'Drain Punch', 'Wild Charge', 'Heavy Slam'],
  }),
]

/** The player's VGC team of six, four of which come to the battle. */
export const GEN9_VGC_NEAR: readonly PokemonSet[] = [
  gen9Set('Flutter Mane', {
    kit: ['Protosynthesis', 'Booster Energy', 'Timid'],
    spread: [{ hp: 4, spa: 252, spe: 252 }, 'Fairy'],
    moves: ['Dazzling Gleam', 'Shadow Ball', 'Moonblast', 'Protect'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Rillaboom', {
    kit: ['Grassy Surge', 'Miracle Seed', 'Adamant'],
    spread: [{ hp: 252, atk: 252, spd: 4 }, 'Fire'],
    moves: ['Fake Out', 'Grassy Glide', 'Wood Hammer', 'U-turn'],
  }),
  gen9Set('Incineroar', {
    kit: ['Intimidate', 'Safety Goggles', 'Careful'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Grass'],
    moves: ['Fake Out', 'Parting Shot', 'Knock Off', 'Flare Blitz'],
  }),
  gen9Set('Garchomp', {
    kit: ['Rough Skin', 'Choice Scarf', 'Jolly'],
    spread: [{ hp: 4, atk: 252, spe: 252 }, 'Steel'],
    moves: ['Earthquake', 'Dragon Claw', 'Rock Slide', 'Stomping Tantrum'],
  }),
  gen9Set('Clefable', {
    kit: ['Unaware', 'Leftovers', 'Bold'],
    spread: [{ hp: 252, def: 252, spd: 4 }, 'Water'],
    moves: ['Follow Me', 'Helping Hand', 'Moonblast', 'Protect'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Cresselia', {
    kit: ['Levitate', 'Sitrus Berry', 'Calm'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Poison'],
    moves: ['Ally Switch', 'Helping Hand', 'Icy Wind', 'Psychic'],
    ivs: NO_ATTACK,
  }),
]

/** The random player's VGC team. */
export const GEN9_VGC_FAR: readonly PokemonSet[] = [
  gen9Set('Gholdengo', {
    kit: ['Good as Gold', 'Life Orb', 'Modest'],
    spread: [{ hp: 252, spa: 252, spd: 4 }, 'Flying'],
    moves: ['Make It Rain', 'Shadow Ball', 'Nasty Plot', 'Protect'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Tornadus', {
    kit: ['Prankster', 'Covert Cloak', 'Timid'],
    spread: [{ hp: 4, spa: 252, spe: 252 }, 'Ghost'],
    moves: ['Bleakwind Storm', 'Tailwind', 'Taunt', 'Protect'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Urshifu-Rapid-Strike', {
    kit: ['Unseen Fist', 'Mystic Water', 'Adamant'],
    spread: [{ hp: 4, atk: 252, spe: 252 }, 'Water'],
    moves: ['Surging Strikes', 'Close Combat', 'Aqua Jet', 'Protect'],
  }),
  gen9Set('Landorus-Therian', {
    kit: ['Intimidate', 'Choice Scarf', 'Jolly'],
    spread: [{ hp: 4, atk: 252, spe: 252 }, 'Flying'],
    moves: ['Earthquake', 'Rock Slide', 'U-turn', 'Stomping Tantrum'],
  }),
  gen9Set('Iron Hands', {
    kit: ['Quark Drive', 'Assault Vest', 'Adamant'],
    spread: [{ hp: 252, atk: 252, spd: 4 }, 'Bug'],
    moves: ['Fake Out', 'Drain Punch', 'Wild Charge', 'Heavy Slam'],
  }),
  gen9Set('Arcanine', {
    kit: ['Intimidate', 'Sitrus Berry', 'Careful'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Water'],
    moves: ['Flare Blitz', 'Extreme Speed', 'Snarl', 'Will-O-Wisp'],
  }),
]

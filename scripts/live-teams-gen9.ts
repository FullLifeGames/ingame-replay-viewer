// The practice battle's two Gen 9 OU sample teams (#194): invented sets of ours at level 100, valid
// for the format in Showdown's validator and in @pkmn/sim's. They hold no Illusion (Emerald refuses
// it) and neither Regenerator nor Natural Cure (they change a benched Pokémon with no log line).
// Revival Blessing has a team of its own below, for the module's run of it (#231). A Choice Band
// gives a pick the game refuses, and Magnet Pull against Corviknight gives one Showdown refuses: the
// live runs press both on purpose.
import type { PokemonSet } from '@pkmn/sim'

const NO_EVS = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
const FULL_IVS = { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }

type Spread = Partial<typeof NO_EVS>

/** What a set holds besides its species; `ivs` lowers what a special attacker keeps at 0. */
interface Build {
  readonly kit: readonly [ability: string, item: string, nature: string]
  readonly spread: readonly [evs: Spread, teraType: string]
  readonly moves: readonly string[]
  readonly ivs?: Spread
}

/** A set of the Gen 9 sample teams at level 100. */
export function gen9Set(species: string, build: Build): PokemonSet {
  const { kit, spread, moves, ivs = {} } = build
  const [ability, item, nature] = kit
  const [evs, teraType] = spread
  return {
    name: species,
    species,
    gender: '',
    level: 100,
    ability,
    item,
    nature,
    evs: { ...NO_EVS, ...evs },
    ivs: { ...FULL_IVS, ...ivs },
    teraType,
    moves: [...moves],
  }
}

const NO_ATTACK = { atk: 0 }

/** Team A: Great Tusk, Gholdengo, Dragonite, Corviknight, Clodsire and a Choice Band Rillaboom. */
export const GEN9_TEAM_A: readonly PokemonSet[] = [
  gen9Set('Great Tusk', {
    kit: ['Protosynthesis', 'Leftovers', 'Jolly'],
    spread: [{ hp: 4, atk: 252, spe: 252 }, 'Water'],
    moves: ['Headlong Rush', 'Close Combat', 'Ice Spinner', 'Rapid Spin'],
  }),
  gen9Set('Gholdengo', {
    kit: ['Good as Gold', 'Air Balloon', 'Timid'],
    spread: [{ spa: 252, spd: 4, spe: 252 }, 'Fighting'],
    moves: ['Make It Rain', 'Shadow Ball', 'Nasty Plot', 'Recover'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Dragonite', {
    kit: ['Multiscale', 'Heavy-Duty Boots', 'Adamant'],
    spread: [{ hp: 4, atk: 252, spe: 252 }, 'Normal'],
    moves: ['Extreme Speed', 'Earthquake', 'Dragon Dance', 'Roost'],
  }),
  gen9Set('Corviknight', {
    kit: ['Pressure', 'Rocky Helmet', 'Impish'],
    spread: [{ hp: 252, def: 168, spd: 88 }, 'Dragon'],
    moves: ['Brave Bird', 'Body Press', 'Roost', 'U-turn'],
  }),
  gen9Set('Clodsire', {
    kit: ['Water Absorb', 'Black Sludge', 'Careful'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Poison'],
    moves: ['Earthquake', 'Gunk Shot', 'Toxic', 'Recover'],
  }),
  gen9Set('Rillaboom', {
    kit: ['Grassy Surge', 'Choice Band', 'Adamant'],
    spread: [{ atk: 252, def: 4, spe: 252 }, 'Grass'],
    moves: ['Grassy Glide', 'Wood Hammer', 'Knock Off', 'U-turn'],
  }),
]

/** Team A with a Pawmot in Clodsire's place, for the module's run of Revival Blessing (#231). */
export const GEN9_TEAM_REVIVAL: readonly PokemonSet[] = GEN9_TEAM_A.map((mon) =>
  mon.species === 'Clodsire'
    ? gen9Set('Pawmot', {
        kit: ['Volt Absorb', 'Leftovers', 'Jolly'],
        spread: [{ hp: 4, atk: 252, spe: 252 }, 'Electric'],
        moves: ['Revival Blessing', 'Close Combat', 'Double Shock', 'Nuzzle'],
      })
    : mon,
)

/** Team B: Kingambit, Iron Valiant, Garganacl, a Choice Specs Dragapult, Dondozo and a Magnet Pull
 * Magnezone. */
export const GEN9_TEAM_B: readonly PokemonSet[] = [
  gen9Set('Kingambit', {
    kit: ['Supreme Overlord', 'Leftovers', 'Adamant'],
    spread: [{ hp: 252, atk: 252, spd: 4 }, 'Dark'],
    moves: ['Kowtow Cleave', 'Sucker Punch', 'Iron Head', 'Swords Dance'],
  }),
  gen9Set('Iron Valiant', {
    kit: ['Quark Drive', 'Booster Energy', 'Timid'],
    spread: [{ spa: 252, spd: 4, spe: 252 }, 'Ghost'],
    moves: ['Moonblast', 'Psyshock', 'Thunderbolt', 'Calm Mind'],
    ivs: NO_ATTACK,
  }),
  gen9Set('Garganacl', {
    kit: ['Purifying Salt', 'Leftovers', 'Careful'],
    spread: [{ hp: 252, def: 4, spd: 252 }, 'Water'],
    moves: ['Salt Cure', 'Earthquake', 'Recover', 'Stealth Rock'],
  }),
  gen9Set('Dragapult', {
    kit: ['Infiltrator', 'Choice Specs', 'Timid'],
    spread: [{ spa: 252, spd: 4, spe: 252 }, 'Ghost'],
    moves: ['Shadow Ball', 'Draco Meteor', 'Flamethrower', 'U-turn'],
  }),
  gen9Set('Dondozo', {
    kit: ['Unaware', 'Leftovers', 'Impish'],
    spread: [{ hp: 252, def: 252, spd: 4 }, 'Grass'],
    moves: ['Wave Crash', 'Body Press', 'Curse', 'Rest'],
  }),
  gen9Set('Magnezone', {
    kit: ['Magnet Pull', 'Leftovers', 'Modest'],
    spread: [{ hp: 252, def: 4, spa: 252 }, 'Flying'],
    moves: ['Thunderbolt', 'Flash Cannon', 'Volt Switch', 'Tri Attack'],
    ivs: NO_ATTACK,
  }),
]

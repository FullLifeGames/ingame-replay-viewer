// The practice battle's two Gen 5 Doubles OU sample teams (#199): invented sets of ours. The near
// team, the player's, holds a Zoroark, whose disguise the game shows, and two members below level
// 100, which the party list prints as "Lv. 50". The far team, the random player's, holds spread
// moves and Protect, which the target screens show. Neither holds Ally Switch, which Black 2 does
// not play yet (#199).
import type { PokemonSet } from '@pkmn/sim'

import { setOf } from '../src/gen5/backend/live-testing.ts'

const NONE = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
/** The EVs of a set with the stats it wants; the rest stays at 0. A level below 100 needs one
 * point beyond a multiple of 4, which the validator reads as meant and which changes no stat. */
const evs = (spread: Partial<typeof NONE>) => ({ ...NONE, ...spread })

type Rest = Partial<PokemonSet>
const member = (species: string, moves: readonly string[], rest: Rest): PokemonSet =>
  setOf(species, moves, rest)

/** The near team: Latios and Metagross lead, Zoroark waits at the back to come in as a disguise;
 * Latios and Heatran stand at level 50. Latios's first move, Helping Hand, aims at the ally
 * alone, so the page's first close must pick another move for it (#199). */
export const DOUBLES_NEAR: readonly PokemonSet[] = [
  member('Latios', ['Helping Hand', 'Draco Meteor', 'Surf', 'Protect'], {
    ability: 'Levitate',
    item: 'Choice Scarf',
    nature: 'Timid',
    level: 50,
    evs: evs({ hp: 5, spa: 252, spe: 252 }),
  }),
  member('Metagross', ['Meteor Mash', 'Earthquake', 'Rock Slide', 'Protect'], {
    ability: 'Clear Body',
    item: 'Leftovers',
    nature: 'Adamant',
    evs: evs({ hp: 252, atk: 252, spe: 4 }),
  }),
  member('Ferrothorn', ['Gyro Ball', 'Leech Seed', 'Power Whip', 'Protect'], {
    ability: 'Iron Barbs',
    item: 'Leftovers',
    nature: 'Relaxed',
    evs: evs({ hp: 252, def: 252, spd: 4 }),
  }),
  member('Zoroark', ['Flamethrower', 'Dark Pulse', 'Nasty Plot', 'Sucker Punch'], {
    ability: 'Illusion',
    item: 'Life Orb',
    nature: 'Timid',
    evs: evs({ hp: 4, spa: 252, spe: 252 }),
  }),
  member('Heatran', ['Heat Wave', 'Earth Power', 'Flash Cannon', 'Protect'], {
    ability: 'Flash Fire',
    item: 'Leftovers',
    nature: 'Modest',
    level: 50,
    evs: evs({ hp: 252, spa: 252, spd: 5 }),
  }),
  member('Scizor', ['Bullet Punch', 'U-turn', 'Swords Dance', 'Protect'], {
    ability: 'Technician',
    item: 'Life Orb',
    nature: 'Adamant',
    evs: evs({ hp: 252, atk: 252, spd: 4 }),
  }),
]

/** The far team: Tyranitar's Rock Slide, Garchomp's Earthquake and Politoed's Icy Wind spread, and
 * each member but one has Protect. */
export const DOUBLES_FAR: readonly PokemonSet[] = [
  member('Tyranitar', ['Rock Slide', 'Crunch', 'Protect', 'Dragon Dance'], {
    ability: 'Sand Stream',
    item: 'Leftovers',
    nature: 'Adamant',
    evs: evs({ hp: 252, atk: 252, spe: 4 }),
  }),
  member('Garchomp', ['Earthquake', 'Dragon Claw', 'Protect', 'Swords Dance'], {
    ability: 'Rough Skin',
    item: 'Life Orb',
    nature: 'Jolly',
    evs: evs({ hp: 4, atk: 252, spe: 252 }),
  }),
  member('Politoed', ['Icy Wind', 'Hydro Pump', 'Protect', 'Helping Hand'], {
    ability: 'Drizzle',
    item: 'Leftovers',
    nature: 'Bold',
    evs: evs({ hp: 252, def: 252, spa: 4 }),
  }),
  member('Thundurus', ['Thunderbolt', 'Hidden Power Ice', 'Taunt', 'Protect'], {
    ability: 'Prankster',
    item: 'Leftovers',
    nature: 'Timid',
    evs: evs({ hp: 4, spa: 252, spe: 252 }),
  }),
  member('Amoonguss', ['Spore', 'Giga Drain', 'Protect', 'Clear Smog'], {
    ability: 'Regenerator',
    item: 'Leftovers',
    nature: 'Calm',
    evs: evs({ hp: 252, def: 4, spd: 252 }),
  }),
  member('Breloom', ['Spore', 'Seed Bomb', 'Mach Punch', 'Bullet Seed'], {
    ability: 'Technician',
    item: 'Focus Sash',
    nature: 'Adamant',
    evs: evs({ hp: 4, atk: 252, spe: 252 }),
  }),
]

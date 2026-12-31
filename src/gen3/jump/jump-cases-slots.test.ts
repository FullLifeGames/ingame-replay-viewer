// The jump to a turn with what a party slot keeps and with empty places (#217), as no test replay
// holds them at the start of a turn.
import { describe, it } from 'vitest'

import { moveOf } from '../tables/lookup'
import type { BattleState } from './battle-state'
import {
  benchedIn,
  type Case,
  double,
  entersLater,
  expectCase,
  placesOf,
  single,
  slotsOf,
  switchTo,
} from './cases-testing'

const SHED_TAIL = moveOf('Shed Tail').number

const BUSTED = [
  '|move|p2a: Tyranitar|Crunch|p1a: Mimikyu',
  '|-activate|p1a: Mimikyu|ability: Disguise',
  '|-damage|p1a: Mimikyu|100/100',
  '|detailschange|p1a: Mimikyu|Mimikyu-Busted',
]
const SUN = [
  '|-weather|SunnyDay',
  '|-formechange|p1a: Castform|Castform-Sunny|[msg]|[from] ability: Forecast',
]
const mega = (name: string, stone: string) => [
  `|detailschange|p1a: ${name}|${name}-Mega`,
  `|-mega|p1a: ${name}|${name}|${stone}`,
]
const PRIMAL = ['|detailschange|p1a: Groudon|Groudon-Primal', '|-primal|p1a: Groudon']

const FORMS: readonly Case[] = [
  {
    name: "Castform's form in the sun",
    log: single(3, 'Castform', 'Tyranitar', ...SUN, '|turn|2'),
    turn: 2,
    holds: (state) =>
      state.weather === 'sun' && placesOf(state).some(({ look }) => look === 'change'),
  },
  {
    name: 'a busted Mimikyu on the field',
    log: single(7, 'Mimikyu', 'Tyranitar', ...BUSTED, '|turn|2'),
    turn: 2,
    holds: (state) => placesOf(state).some(({ look }) => look === 'disguise'),
  },
  {
    name: 'a busted Mimikyu on the bench that comes back',
    log: single(
      7,
      ...(['Mimikyu', 'Tyranitar'] as const),
      ...[...BUSTED, '|turn|2', switchTo('p1a', 'Skarmory'), '|turn|3'],
      '|switch|p1a: Mimikyu|Mimikyu-Busted|100/100',
    ),
    turn: 3,
    holds: (state, rest) =>
      benchedIn(state).some((slot) => slot?.lasting !== undefined) && entersLater(rest),
  },
  {
    name: 'Palafin, which turned into its Hero form as it left',
    log: single(
      9,
      ...(['Palafin', 'Tyranitar'] as const),
      '|detailschange|p1a: Palafin|Palafin-Hero',
      ...[switchTo('p1a', 'Dugtrio'), '|turn|2'],
      '|switch|p1a: Palafin|Palafin-Hero|100/100',
    ),
    turn: 2,
    holds: (state, rest) =>
      benchedIn(state).some((slot) => slot?.lasting?.look === 'none') && entersLater(rest),
  },
  {
    name: 'a Primal on the field',
    log: single(7, 'Groudon', 'Tyranitar', ...PRIMAL, '|turn|2'),
    turn: 2,
    holds: (state) => placesOf(state).some(({ look }) => look === 'primal'),
  },
  {
    name: 'a Primal on the bench that comes back',
    log: single(
      7,
      ...(['Groudon', 'Tyranitar'] as const),
      ...[...PRIMAL, '|turn|2', switchTo('p1a', 'Skarmory'), '|turn|3'],
      '|switch|p1a: Groudon|Groudon-Primal|100/100',
    ),
    turn: 3,
    holds: (state, rest) =>
      benchedIn(state).some((slot) => slot?.lasting?.look === 'primal') && entersLater(rest),
  },
  {
    name: 'a Tera forme behind its doll',
    log: single(
      9,
      ...(['Ogerpon', 'Tyranitar'] as const),
      '|move|p1a: Ogerpon|Substitute|p1a: Ogerpon',
      '|-start|p1a: Ogerpon|Substitute',
      '|turn|2',
      '|-terastallize|p1a: Ogerpon|Water',
      '|detailschange|p1a: Ogerpon|Ogerpon-Wellspring-Tera, F, tera:Water',
      '|turn|3',
    ),
    turn: 3,
    holds: (state) =>
      placesOf(state).some(({ doll }) => doll) &&
      slotsOf(state).some(({ teraType, lasting }) => teraType !== undefined && lasting),
  },
]

const TWO_MEGAS = [
  ...[...mega('Blastoise', 'Blastoisinite'), '|turn|2', switchTo('p1a', 'Venusaur')],
  ...[...mega('Venusaur', 'Venusaurite'), '|turn|3', switchTo('p1a', 'Skarmory'), '|turn|4'],
]

const BENCHES: readonly Case[] = [
  {
    name: 'two Megas on one bench that both come back',
    log: single(
      7,
      ...(['Blastoise', 'Tyranitar'] as const),
      ...TWO_MEGAS,
      '|switch|p1a: Blastoise|Blastoise-Mega|100/100',
      '|switch|p1a: Venusaur|Venusaur-Mega|100/100',
    ),
    turn: 4,
    holds: (state) => benchedIn(state).filter((slot) => slot?.gimmick === 'mega').length === 2,
  },
  {
    name: 'a Mega that fainted and comes back from a revival',
    log: single(
      9,
      ...(['Blastoise', 'Tyranitar'] as const),
      ...[...mega('Blastoise', 'Blastoisinite'), '|-damage|p1a: Blastoise|0 fnt'],
      ...['|faint|p1a: Blastoise', '|detailschange|p1: Blastoise|Blastoise|[silent]'],
      ...[switchTo('p1a', 'Rabsca'), '|turn|2'],
      '|move|p1a: Rabsca|Revival Blessing|p1a: Rabsca',
      '|-heal|p1: Blastoise|50/100|[from] move: Revival Blessing',
      '|switch|p1a: Blastoise|Blastoise|50/100',
    ),
    turn: 2,
    holds: (state, rest) =>
      benchedIn(state).some((slot) => slot?.hp === 0 && slot.gimmick === undefined) &&
      entersLater(rest),
  },
  {
    name: "Shed Tail's newcomer, behind the doll that its maker left and without its stages",
    log: single(
      9,
      ...(['Cyclizar', 'Tyranitar'] as const),
      '|-boost|p1a: Cyclizar|atk|2',
      '|move|p1a: Cyclizar|Shed Tail|p1a: Cyclizar',
      '|-start|p1a: Cyclizar|Substitute|[from] move: Shed Tail',
      '|switch|p1a: Skarmory|Skarmory|100/100|[from] Shed Tail',
      '|turn|2',
    ),
    turn: 2,
    holds: (state, _rest, before) =>
      before.some((one) => one.op === 'move' && one.move === SHED_TAIL) &&
      placesOf(state).some(({ doll, substitute }) => doll && substitute) &&
      placesOf(state).every(({ stages }) => Object.values(stages).every((sum) => sum === 0)),
  },
]

const FAINTED = ['|-damage|p1b: Skarmory|0 fnt', '|faint|p1b: Skarmory']
const EMPTY: readonly Case[] = [
  {
    name: 'an empty place',
    log: double(5, ['Dugtrio', 'Skarmory', 'Tyranitar', 'Zapdos'], ...FAINTED, '|turn|2'),
    turn: 2,
    holds: (state) => placesOf(state).filter(({ left }) => left === 'faint').length === 1,
  },
  {
    name: 'an empty place on each side',
    log: double(
      5,
      ['Dugtrio', 'Skarmory', 'Tyranitar', 'Zapdos'],
      ...FAINTED,
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|turn|2',
    ),
    turn: 2,
    holds: (state) => placesOf(state).filter(({ left }) => left === 'faint').length === 2,
  },
]

const REVIVE = [
  '|move|p1b: Rabsca|Revival Blessing|p1b: Rabsca',
  '|-heal|p1: Blastoise|50/100|[from] move: Revival Blessing',
]
const LEAVES = (place: string, name: string) => [
  `|-damage|${place}: ${name}|0 fnt`,
  `|faint|${place}: ${name}`,
]
const RETURNS = (place: string) => `|switch|${place}: Blastoise|Blastoise|50/100`
/** Showdown takes the Mega back at the faint. */
const MEGA_ENDS = '|detailschange|p1: Blastoise|Blastoise|[silent]'
const FALLEN_MEGA = [
  ...[...mega('Blastoise', 'Blastoisinite'), ...LEAVES('p1a', 'Blastoise'), MEGA_ENDS, '|turn|2'],
  ...REVIVE,
]
const REVIVED_IN = ['Blastoise', 'Rabsca', 'Tyranitar', 'Zapdos']

/** The places of a side that name one slot, by how each Pokémon left. */
const sameSlot = ({ places }: BattleState) =>
  (['near', 'far'] as const).flatMap((side) => {
    const [left, right] = [places[side], places[`${side}Right`]]
    return left?.slot === right?.slot ? [[left?.left, right?.left]] : []
  })

const REVIVALS: readonly Case[] = [
  {
    name: 'a fallen Mega whose place is empty until a revival brings it back',
    log: double(9, REVIVED_IN, ...FALLEN_MEGA, RETURNS('p1a')),
    turn: 2,
    holds: (state, rest) =>
      placesOf(state).some(({ left }) => left === 'faint') &&
      slotsOf(state).some(({ species, base }) => species !== base) &&
      entersLater(rest),
  },
  {
    name: 'a fallen Pokémon with a lasting form whose place is empty until a revival brings it back',
    log: double(
      ...([9, ['Palafin', 'Rabsca', 'Tyranitar', 'Zapdos']] as const),
      '|detailschange|p1a: Palafin|Palafin-Hero',
      ...[...LEAVES('p1a', 'Palafin'), '|turn|2', REVIVE[0] ?? ''],
      '|-heal|p1: Palafin|50/100|[from] move: Revival Blessing',
      '|switch|p1a: Palafin|Palafin-Hero|50/100',
    ),
    turn: 2,
    holds: (state, rest) =>
      placesOf(state).some(({ left }) => left === 'faint') &&
      slotsOf(state).some(({ lasting }) => lasting !== undefined) &&
      entersLater(rest),
  },
  {
    name: 'a revived Mega beside the place it left',
    log: double(
      9,
      REVIVED_IN,
      ...[...FALLEN_MEGA, ...LEAVES('p1b', 'Rabsca'), RETURNS('p1b'), '|turn|3'],
    ),
    turn: 3,
    holds: (state) => sameSlot(state).some(([left, right]) => left === 'faint' && !right),
  },
  {
    name: 'two empty places that one Pokémon left',
    log: double(
      9,
      REVIVED_IN,
      ...[...FALLEN_MEGA, ...LEAVES('p1b', 'Rabsca'), RETURNS('p1b')],
      ...[...LEAVES('p1b', 'Blastoise'), '|turn|3'],
    ),
    turn: 3,
    holds: (state) => sameSlot(state).some((left) => left.every((one) => one === 'faint')),
  },
]

describe.each(['p1', 'p2'] as const)('a jump with %s near', (near) => {
  it.each([...FORMS, ...BENCHES, ...EMPTY, ...REVIVALS])('opens with $name', (one) => {
    expectCase(one, near)
  })
})

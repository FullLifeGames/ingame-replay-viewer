// The jump to a turn with a copy, a hidden Pokémon or a disguise on the field (#217), which no test
// replay holds at the start of a turn.
import { describe, it } from 'vitest'

import { type Case, double, expectCase, placesOf, single, slotsOf, switchTo } from './cases-testing'

const TRANSFORM = [
  '|move|p1a: Ditto|Transform|p2a: Tyranitar',
  '|-transform|p1a: Ditto|p2a: Tyranitar',
  '|turn|2',
]
const FLY = [
  '|move|p1a: Skarmory|Fly|p2a: Tyranitar|[still]',
  '|-prepare|p1a: Skarmory|Fly|p2a: Tyranitar',
]
const FLY_HIT = ['|move|p1a: Skarmory|Fly|p2a: Tyranitar', '|-damage|p2a: Tyranitar|60/100']
const SUBSTITUTE = [
  '|move|p1a: Skarmory|Substitute|p1a: Skarmory',
  '|-start|p1a: Skarmory|Substitute',
  '|-damage|p1a: Skarmory|75/100',
]
const COPIES: readonly Case[] = [
  {
    name: 'a copy whose target is there',
    log: single(3, 'Ditto', 'Tyranitar', ...TRANSFORM),
    turn: 2,
    holds: (state) => placesOf(state).some(({ copy }) => copy !== undefined),
  },
  {
    name: 'a copy whose target has left',
    log: single(3, 'Ditto', 'Tyranitar', ...TRANSFORM, switchTo('p2a', 'Skarmory'), '|turn|3'),
    turn: 3,
    holds: (state) => {
      const copy = placesOf(state).find((place) => place.copy !== undefined)?.copy
      return copy !== undefined && state.places[copy.side]?.slot !== copy.slot
    },
  },
  {
    name: 'a copy behind a doll, whose target Mega Evolved after it',
    log: single(
      7,
      ...(['Ditto', 'Tyranitar'] as const),
      ...TRANSFORM,
      '|move|p1a: Ditto|Substitute|p1a: Ditto',
      '|-start|p1a: Ditto|Substitute',
      '|detailschange|p2a: Tyranitar|Tyranitar-Mega',
      '|-mega|p2a: Tyranitar|Tyranitar|Tyranitarite',
      '|turn|3',
    ),
    turn: 3,
    holds: (state) =>
      placesOf(state).some(({ copy, doll }) => copy !== undefined && doll) &&
      slotsOf(state).some(({ gimmick }) => gimmick === 'mega'),
  },
  {
    name: 'a copy that Dynamaxed',
    log: single(8, 'Ditto', 'Tyranitar', ...TRANSFORM, '|-start|p1a: Ditto|Dynamax', '|turn|3'),
    turn: 3,
    holds: (state) =>
      placesOf(state).some(({ copy }) => copy !== undefined) &&
      slotsOf(state).some(({ gimmick }) => gimmick === 'dynamax'),
  },
]

const HIDDEN: readonly Case[] = [
  {
    name: 'a Pokémon in the air from Fly, behind its doll',
    log: single(
      3,
      'Skarmory',
      'Tyranitar',
      ...SUBSTITUTE,
      '|turn|2',
      ...FLY,
      '|turn|3',
      ...FLY_HIT,
    ),
    turn: 3,
    holds: (state) => placesOf(state).some(({ hidden, doll }) => hidden !== undefined && doll),
  },
  {
    name: 'a Fly at a place that its target left empty',
    log: double(
      5,
      ['Skarmory', 'Dugtrio', 'Tyranitar', 'Zapdos'],
      ...FLY,
      '|move|p1b: Dugtrio|Earthquake|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|0 fnt',
      '|faint|p2a: Tyranitar',
      '|turn|2',
    ),
    turn: 2,
    holds: (state) =>
      placesOf(state).some(
        ({ hidden }) => hidden !== undefined && state.places[hidden.target]?.left === 'faint',
      ),
  },
  {
    name: 'both Pokémon of a Sky Drop',
    log: double(
      5,
      ['Dugtrio', 'Skarmory', 'Tyranitar', 'Zapdos'],
      '|move|p2b: Zapdos|Sky Drop|p1a: Dugtrio|[still]',
      '|-prepare|p2b: Zapdos|Sky Drop|p1a: Dugtrio',
      '|turn|2',
    ),
    turn: 2,
    holds: (state) => placesOf(state).filter(({ hidden }) => hidden !== undefined).length === 2,
  },
]

const DISGUISES: readonly Case[] = [
  {
    name: 'a disguised Zoroark',
    log: single(
      5,
      ...(['Skarmory', 'Tyranitar'] as const),
      switchTo('p1a', 'Latios'),
      '|turn|2',
      '|-damage|p1a: Latios|40/100',
      '|replace|p1a: Zoroark|Zoroark, M',
      '|-end|p1a: Zoroark|Illusion',
    ),
    turn: 2,
    holds: (_state, rest) => rest.some(({ op }) => op === 'illusionOff'),
  },
  {
    name: 'a disguised Zoroark beside the Pokémon it copies, each with HP and a status of its own',
    log: double(
      5,
      ['Lucario', 'Pelipper', 'Tyranitar', 'Zapdos'],
      '|-damage|p1b: Pelipper|30/100 brn',
      '|-status|p1b: Pelipper|brn',
      switchTo('p1a', 'Pelipper', '80/100'),
      '|turn|2',
      '|replace|p1b: Zoroark|Zoroark, M',
    ),
    turn: 2,
    holds: ({ places }) =>
      (['near', 'far'] as const).some((side) => {
        const [left, right] = [places[side], places[`${side}Right`]]
        return left?.slot === right?.slot && left?.hp !== right?.hp
      }),
  },
]

describe.each(['p1', 'p2'] as const)('a jump with %s near', (near) => {
  it.each([...COPIES, ...HIDDEN, ...DISGUISES])('opens with $name', (one) => {
    expectCase(one, near)
  })
})

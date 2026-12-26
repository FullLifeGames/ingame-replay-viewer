// The jump into a Gigantamax (#259): the form is a FORM_CHANGE that draws nothing, which the
// catch-up plays at a turn under the Dynamax, and no longer after its end.
import { describe, it } from 'vitest'

import { speciesOf } from '../tables/lookup'
import { type Case, expectCase, single, switchTo } from './cases-testing'

const START = '|-start|p1a: Gengar|Dynamax|Gmax'
const END = '|-end|p1a: Gengar|Dynamax'
const gmax = speciesOf('Gengar-Gmax').number
const gengar = speciesOf('Gengar').number

const TURNS = [START, '|turn|2', '|turn|3', END, '|turn|4']

const CASES: readonly Case[] = [
  {
    name: 'the second turn of a Gigantamax shows the form',
    log: single(8, 'Gengar', 'Tyranitar', ...TURNS),
    turn: 2,
    holds: ({ places, parties }) =>
      places.near?.species === gmax && parties.near[0]?.species === gmax,
  },
  {
    name: 'a turn after its end shows the Pokémon’s own form',
    log: single(8, 'Gengar', 'Tyranitar', ...TURNS),
    turn: 4,
    holds: ({ places, parties }) =>
      places.near?.species === gengar && parties.near[0]?.species === gengar,
  },
  {
    name: 'a Pokémon that left under its Gigantamax comes back in its own form',
    log: single(
      8,
      'Gengar',
      'Tyranitar',
      START,
      '|turn|2',
      END,
      switchTo('p1a', 'Skarmory'),
      '|turn|3',
      switchTo('p1a', 'Gengar'),
      '|turn|4',
    ),
    turn: 3,
    holds: ({ parties }) => parties.near[0]?.species === gengar,
  },
]

describe('a jump around a Gigantamax (#259)', () => {
  it.each(CASES)('opens $name', (one) => {
    expectCase(one, 'p1')
  })
})

import { describe, expect, it } from 'vitest'
import { PLACES } from '../../gen5/background.ts'
import { sceneryRows, type SceneryRowsState } from './scenery-rows.ts'

const firsts = PLACES.map(([first]) => first)

const rows = (state: Partial<SceneryRowsState> = {}) =>
  sceneryRows({
    choice: undefined,
    takes: 'now',
    walk: 'off',
    missing: firsts,
    ...state,
  })

const tiles = (state?: Partial<SceneryRowsState>) => rows(state).groups.flatMap((g) => g.tiles)

describe('the top of the panel', () => {
  it.each(['now', 'after-turn', 'after-pick'] as const)(
    'offers the walk in a running battle without a picture (%s)',
    (takes) => {
      expect(rows({ takes }).top).toStrictEqual({
        line: 'Your game can take small pictures of the places. It stands still for 10 to 20 seconds.',
        button: { word: 'Take the pictures', off: false },
      })
    },
  )

  it('counts the places that still lack a picture', () => {
    expect(rows({ missing: firsts.slice(13) }).top).toStrictEqual({
      line: '19 places have no picture yet.',
      button: { word: 'Take the pictures', off: false },
    })
    expect(rows({ missing: firsts.slice(31) }).top?.line).toBe('1 place has no picture yet.')
  })

  it('says that an asked walk starts after the turn', () => {
    expect(rows({ walk: 'asked', takes: 'after-turn' }).top).toStrictEqual({
      line: 'The pictures start after this turn.',
      button: { word: 'Stop', off: false },
    })
  })

  it.each(['covering', 'on'] as const)('counts the pictures of a walk (%s)', (walk) => {
    expect(rows({ walk, missing: firsts.slice(13) }).top).toStrictEqual({
      line: 'Taking pictures: 13 of 32',
      button: { word: 'Stop', off: false },
    })
  })

  it('has nothing left to stop while the scenery comes back', () => {
    expect(rows({ walk: 'returning', missing: firsts.slice(5) }).top?.button).toStrictEqual({
      word: 'Stop',
      off: true,
    })
  })

  it.each(['at-start', 'once-started', 'next-battle'] as const)(
    'waits for a battle (%s)',
    (takes) => {
      for (const missing of [firsts, firsts.slice(3)])
        expect(rows({ takes, missing }).top).toStrictEqual({
          line: 'Your game takes the pictures during a battle.',
          button: { word: 'Take the pictures', off: true },
        })
    },
  )

  it('goes once every place has its picture', () => {
    expect(rows({ missing: [] }).top).toBeUndefined()
    expect(rows({ missing: [], walk: 'returning' }).top).toBeUndefined()
    expect(rows({ missing: [], takes: 'next-battle' }).top).toBeUndefined()
  })
})

describe('the list of the panel', () => {
  it('shows the first row and the places in four groups, in the order of the set', () => {
    expect(rows().asGiven).toStrictEqual({ word: 'As the battle gives it', chosen: true })
    expect(rows().groups.map((g) => [g.word, g.tiles.length])).toStrictEqual([
      ['League', 5],
      ['Arenas', 9],
      ['Outdoors and caves', 8],
      ['Film sets', 10],
    ])
    for (const group of rows().groups) {
      const at = group.tiles.map((tile) => firsts.indexOf(tile.place))
      expect(at).toStrictEqual([...at].sort((a, b) => a - b))
    }
  })

  it('marks the places that have a picture', () => {
    const filled = tiles({ missing: firsts.filter((name) => name !== 'route_19') })
    expect(filled.filter((tile) => tile.picture).map((tile) => tile.place)).toStrictEqual([
      'route_19',
    ])
  })

  it('frames the place of the chosen look and stands the select on it', () => {
    const now = rows({ choice: 'route_19_autumn_water' })
    expect(now.asGiven.chosen).toBe(false)
    expect(tiles({ choice: 'route_19_autumn_water' }).filter((t) => t.chosen)).toStrictEqual([
      { place: 'route_19', word: 'Route 19', picture: false, chosen: true },
    ])
    expect(now.looks).toHaveLength(29)
    expect(now.looks?.filter((look) => look.chosen)).toStrictEqual([
      { name: 'route_19_autumn_water', word: 'Autumn, on water', chosen: true },
    ])
  })

  it('offers no look for a place with one, nor for the first row', () => {
    expect(rows({ choice: 'competition' }).looks).toBeUndefined()
    expect(rows().looks).toBeUndefined()
  })

  it.each([
    ['now', undefined],
    ['after-turn', 'Changes after this turn.'],
    ['after-pick', 'Changes after your pick.'],
    ['at-start', 'The battle starts with it.'],
    ['once-started', 'Changes once the battle has started.'],
    ['next-battle', 'The next battle starts with it.'],
  ] as const)('says when a choice counts (%s)', (takes, note) => {
    expect(rows({ takes }).note).toBe(note)
  })
})

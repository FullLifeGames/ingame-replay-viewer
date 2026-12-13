// The lines that mostly doubles log (#160): each move's animation, then the game's own line.
import { describe, expect, it } from 'vitest'

import { moveOf } from '../tables/lookup'
import { doublesSceneOf, shield, textOf, translatedDouble } from '../testing'

/** The scene of `name` used on the near side's right, at `target`, with the line it logs. */
const SUPPORT: readonly [string, { target: string; at: string; logs: string; says: string }][] = [
  [
    'Tailwind',
    {
      target: 'p1b: Skarmory',
      at: 'nearRight',
      logs: '|-sidestart|p1: Alice|move: Tailwind',
      says: 'A tailwind started blowing on your side!',
    },
  ],
  [
    'Rage Powder',
    {
      target: 'p1b: Skarmory',
      at: 'nearRight',
      logs: '|-singleturn|p1b: Skarmory|move: Rage Powder',
      says: 'Skarmory became the center of attention!',
    },
  ],
  [
    'Follow Me',
    {
      target: 'p1b: Skarmory',
      at: 'nearRight',
      logs: '|-singleturn|p1b: Skarmory|move: Follow Me',
      says: 'Skarmory became the center of attention!',
    },
  ],
  [
    'Helping Hand',
    {
      target: 'p1a: Dugtrio',
      at: 'near',
      logs: '|-singleturn|p1a: Dugtrio|Helping Hand|[of] p1b: Skarmory',
      says: 'Skarmory is ready to help Dugtrio!',
    },
  ],
  [
    'Wide Guard',
    {
      target: 'p1b: Skarmory',
      at: 'nearRight',
      logs: '|-singleturn|p1b: Skarmory|Wide Guard',
      says: 'Wide Guard now protects your side!',
    },
  ],
  // The side protections of the pinned expansion say one line (`B_MSG_PROTECTED_TEAM`, #203).
  ...['Quick Guard', 'Mat Block', 'Crafty Shield'].map((name): (typeof SUPPORT)[number] => [
    name,
    {
      target: 'p1b: Skarmory',
      at: 'nearRight',
      logs: `|-singleturn|p1b: Skarmory|move: ${name}`,
      says: `${name} now protects your side!`,
    },
  ]),
]

describe('a move that helps its side', () => {
  it.each(SUPPORT)('%s plays, then says its line', (name, { target, at, logs, says }) => {
    const lines = [`|move|p1b: Skarmory|${name}|${target}`, logs]

    expect(doublesSceneOf(...lines)).toEqual([
      `Skarmory used ${name}!`,
      { op: 'move', user: 'nearRight', target: at, move: moveOf(name).number, animTurn: 0 },
      says,
    ])
    expect(translatedDouble(...lines).fallbacks).toEqual([])
  })
})

describe("Tailwind's end", () => {
  it.each([
    ['p1: Alice', "Your side's tailwind petered out!"],
    ['p2: Bob', "The opposing side's tailwind petered out!"],
  ])('is said for the side of %s', (side, says) => {
    const end = `|-sideend|${side}|move: Tailwind`

    expect(doublesSceneOf(end)).toEqual([says])
    expect(translatedDouble(end).fallbacks).toEqual([])
  })
})

describe('a block by Wide Guard', () => {
  it('shields each Pokémon it guards and says the line of Protect, and the spread move does not play', () => {
    const lines = [
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] ',
      '|-activate|p2a: Tyranitar|move: Wide Guard',
      '|-activate|p2b: Zapdos|move: Wide Guard',
    ]

    const scene = doublesSceneOf(...lines)
    expect(scene.slice(1)).toEqual([
      ...shield('far'),
      'The opposing Tyranitar protected itself!',
      ...shield('farRight'),
      'The opposing Zapdos protected itself!',
    ])
    expect(translatedDouble(...lines).fallbacks).toEqual([])
  })
})

// Scene: a priority move at the left foe, which Quick Guard guards, a status move at it, which
// Crafty Shield guards, and a damaging one at it, which Mat Block guards. The block says Protect's
// line (`BattleScript_TargetProtected`, `GetProtectType` in the pin) and the move does not play.
describe.each([
  ['Quick Guard', 'Quick Attack'],
  ['Mat Block', 'Tackle'],
  ['Crafty Shield', 'Growl'],
])('a block by %s', (guard, attack) => {
  it('says the line of Protect and plays no move, as a block by Protect does', () => {
    const lines = (by: string) => [
      `|move|p1a: Dugtrio|${attack}|p2a: Tyranitar`,
      `|-activate|p2a: Tyranitar|move: ${by}`,
    ]

    expect(doublesSceneOf(...lines(guard))).toEqual(doublesSceneOf(...lines('Protect')))
    expect(textOf(doublesSceneOf(...lines(guard)))).toEqual([
      `Dugtrio used ${attack}!`,
      'The opposing Tyranitar protected itself!',
    ])
    expect(translatedDouble(...lines(guard)).fallbacks).toEqual([])
  })
})

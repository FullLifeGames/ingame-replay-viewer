// A disguised Zoroark on a replay's real HP (#218): it plays by the party slot of the Pokémon it
// copies, whose maximum is another one.
import { describe, expect, it } from 'vitest'

import {
  SINGLE,
  DOUBLE,
  FLUSH,
  PAUSE,
  battle,
  opsOf,
  single,
  double,
  maxHp,
  hp,
  switchIn,
  withdraw,
} from './max-hp-testing'

describe("a disguise's end with real HP", () => {
  it('gives Zoroark the maximum of its `replace`, and the copied Pokémon its own as it enters', () => {
    const { parties, ...rest } = battle(8, SINGLE, [
      '|switch|p1a: Latios|Latios, M|219/219',
      '|-damage|p1a: Latios|100/219',
      '|replace|p1a: Zoroark|Zoroark, M',
      '|-end|p1a: Zoroark|Illusion',
      '|-damage|p1a: Zoroark|50/219',
      '|switch|p1a: Latios|Latios, M|301/301',
    ])
    const scene = opsOf({ parties, ...rest })

    expect(parties.near.slice(0, 3).map((mon) => mon?.maxHp)).toEqual([291, 219, 219])
    expect(scene.filter(({ op }) => op !== 'hit')).toEqual([
      withdraw('near'),
      switchIn('near', 1, 219),
      hp('near', 100),
      { op: 'illusionOff', side: 'near', slot: 2 },
      hp('near', 50),
      withdraw('near'),
      maxHp('near', 1, 301, 301),
      switchIn('near', 1, 301),
    ])
  })

  // The disguise fell under a Dynamax: the doubled maximum goes to Zoroark's slot first.
  it('writes MAX_HP for the slot ahead of ILLUSION_OFF where the disguise had another', () => {
    const scene = single(
      '|switch|p1a: Latios|Latios, M|219/219',
      '|-start|p1a: Latios|Dynamax|',
      '|-heal|p1a: Latios|438/438|[silent]',
      '|switch|p1a: Cradily|Cradily, L87, M|291/291',
      '|switch|p1a: Zoroark|Zoroark, M|219/219',
      '|switch|p1a: Latios|Latios, M|438/438',
      '|replace|p1a: Zoroark|Zoroark, M',
    )

    expect(scene.slice(-2)).toEqual([
      maxHp('near', 2, 438, 438),
      { op: 'illusionOff', side: 'near', slot: 2 },
    ])
  })

  // The log wrote the Dynamax under the disguise's name, and writes no end at a faint.
  it('ends the Dynamax of the disguise at the faint, on the usual maximum', () => {
    const scene = single(
      '|switch|p1a: Latios|Latios, M|219/219',
      '|-start|p1a: Latios|Dynamax|',
      '|-heal|p1a: Latios|438/438|[silent]',
      '|-damage|p1a: Latios|300/438',
      '|replace|p1a: Zoroark|Zoroark, M',
      '|-damage|p1a: Zoroark|0 fnt',
      '|faint|p1a: Zoroark',
    )

    expect(scene.slice(-5)).toEqual([
      FLUSH,
      maxHp('near', 2, 219, 0),
      { op: 'dynamaxEnd', side: 'near' },
      PAUSE,
      { op: 'faint', side: 'near' },
    ])
  })
})

// Zoroark stands at the right as Latios, by the party slot of the Latios beside it.
describe('a disguised Zoroark beside the Pokémon it copies', () => {
  const DISGUISED = '|switch|p1b: Latios|Latios, M|219/219'
  const ENTERS = [
    withdraw('nearRight'),
    maxHp('nearRight', 0, 219, 219),
    switchIn('nearRight', 0, 219),
  ]

  it('keeps each on its own maximum, with no MAX_HP between their HPs', () => {
    const scene = double(
      DISGUISED,
      '|-damage|p1a: Latios|200/301',
      '|-damage|p1b: Latios|100/219',
      '|-damage|p1a: Latios|150/301',
    )

    expect(scene.filter(({ op }) => op !== 'hit')).toEqual([
      ...ENTERS,
      hp('near', 200),
      hp('nearRight', 100),
      hp('near', 150),
    ])
  })

  it('moves the bars of a spread one by one, with no TOGETHER', () => {
    const scene = double(
      DISGUISED,
      '|move|p2a: Tyranitar|Rock Slide|p1a: Latios|[spread] p1a,p1b',
      '|-damage|p1a: Latios|200/301',
      '|-damage|p1b: Latios|100/219',
    )
    const bars = scene.findIndex(({ op }) => op === 'hp')

    expect(scene.slice(bars, bars + 2)).toEqual([hp('near', 200), hp('nearRight', 100)])
    expect(scene[bars - 1]?.op).toBe('hit')
  })

  // The two may differ in the maximum alone, or in the HP alone.
  it.each([
    { real: 200, left: 100, max: 219 },
    { real: 100, left: 100, max: 219 },
    { real: 200, left: 100, max: 301 },
  ])(
    "gives the shared slot back at the disguise's end: $real/301 beside $left/$max",
    ({ real, left, max }) => {
      const scene = double(
        `|switch|p1b: Latios|Latios, M|${String(max)}/${String(max)}`,
        `|-damage|p1a: Latios|${String(real)}/301`,
        `|-damage|p1b: Latios|${String(left)}/${String(max)}`,
        '|replace|p1b: Zoroark|Zoroark, M',
      )

      expect(scene.slice(-2)).toEqual([
        { op: 'illusionOff', side: 'nearRight', slot: 2 },
        maxHp('near', 0, 301, real),
      ])
    },
  )

  it('gives nothing back to a Pokémon that fell', () => {
    const scene = double(
      DISGUISED,
      '|-damage|p1a: Latios|0 fnt',
      '|faint|p1a: Latios',
      '|drag|p1b: Skarmory|Skarmory, M|271/271',
    )

    expect(scene.slice(-2)).toEqual([withdraw('nearRight'), switchIn('nearRight', 1, 271)])
  })

  // Revival Blessing: the slot holds the maximum of the disguise that stayed.
  it('gives a revived Pokémon its own maximum at the place where it fell', () => {
    const scene = double(
      DISGUISED,
      '|-damage|p1a: Latios|0 fnt',
      '|faint|p1a: Latios',
      '|switch|p1a: Latios|Latios, M|150/301',
    )

    expect(scene.slice(-3)).toEqual([
      { op: 'faint', side: 'near' },
      maxHp('near', 0, 301, 150),
      switchIn('near', 0, 150),
    ])
  })

  // Percent sides keep their stream as it was, whichever numbers the slot holds.
  it('writes nothing on a side with percentages', () => {
    const percent = DOUBLE.map((line) => line.replace(/\d+\/\d+$/, '100/100'))
    const { instructions } = battle(5, percent, [
      '|switch|p1b: Latios|Latios, M|50/100',
      '|-damage|p1a: Latios|20/100',
      '|-damage|p1b: Latios|40/100',
      '|replace|p1b: Zoroark|Zoroark, M',
    ])

    expect(instructions.map(({ instruction }) => instruction.op)).not.toContain('maxHp')
  })

  it('gives it back when one of the two is withdrawn, and only where the numbers differ', () => {
    const scene = (...lines: string[]) =>
      double(DISGUISED, ...lines, '|drag|p1b: Skarmory|Skarmory, M|271/271')

    expect(scene().slice(-3)).toEqual([
      withdraw('nearRight'),
      maxHp('near', 0, 301, 301),
      switchIn('nearRight', 1, 271),
    ])
    expect(scene('|-damage|p1a: Latios|200/301').slice(-2)).toEqual([
      withdraw('nearRight'),
      switchIn('nearRight', 1, 271),
    ])
  })
})

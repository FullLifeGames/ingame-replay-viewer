// What only a double logs (#157): two allies that change places, the Pledge moves of two allies
// that become one, whom a spread move hits, and an ally's Helping Hand.
import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf, eventsAt, NEXT, scriptOf } from '../testing'

const DUGTRIO = { side: 'near', index: 0, position: 'left' } as const
const SKARMORY = { side: 'near', index: 1, position: 'right' } as const
const TYRANITAR = { side: 'far', index: 0, position: 'left' } as const
const ZAPDOS = { side: 'far', index: 1, position: 'right' } as const

const ALLY_SWITCH = { kind: 'move', name: 'Ally Switch' } as const

describe('two allies that change places', () => {
  it('carry the positions they leave, with what moved them', () => {
    const script = doublesScriptOf('|swap|p2b: Zapdos|0|[from] move: Ally Switch')

    expect(eventsAt(script, DOUBLES_NEXT)).toEqual([
      { kind: 'swap', line: DOUBLES_NEXT, who: ZAPDOS, ally: TYRANITAR, cause: ALLY_SWITCH },
    ])
  })

  it('name the left one first when it is the one that moves', () => {
    const script = doublesScriptOf('|swap|p1a: Dugtrio|1|[from] move: Ally Switch')

    expect(eventsAt(script, DOUBLES_NEXT)).toMatchObject([{ who: DUGTRIO, ally: SKARMORY }])
  })

  it('stand in their new positions on the next line', () => {
    const script = doublesScriptOf('|swap|p2b: Zapdos|0', '|-damage|p2a: Zapdos|80/100')

    expect(eventsAt(script, DOUBLES_NEXT + 1)).toMatchObject([
      { kind: 'damage', who: { ...ZAPDOS, position: 'left' } },
    ])
  })

  it('cannot change places when the other one has fainted', () => {
    const lines = ['|faint|p2a: Tyranitar', '|swap|p2b: Zapdos|0']

    expect(() => doublesScriptOf(...lines)).toThrow('no Pokémon stands in p2a')
  })
})

describe('the Pledge moves of two allies', () => {
  it('name the one that waits and the ally it waits for', () => {
    const script = doublesScriptOf('|-waiting|p1a: Dugtrio|p1b: Skarmory')

    expect(eventsAt(script, DOUBLES_NEXT)).toEqual([
      { kind: 'waiting', line: DOUBLES_NEXT, who: DUGTRIO, ally: SKARMORY },
    ])
  })

  it('become one move on a line that names no Pokémon', () => {
    const script = doublesScriptOf('|-combine')

    expect(eventsAt(script, DOUBLES_NEXT)).toEqual([{ kind: 'combine', line: DOUBLES_NEXT }])
  })
})

describe("a double's line in a single", () => {
  it.each(['|swap|p2a: Tyranitar|1', '|-waiting|p1a: Dugtrio|p1a: Dugtrio', '|-combine'])(
    'stays unsupported: %j',
    (text) => {
      const script = scriptOf(text)
      const detail = 'a side of a single has one position'

      expect(eventsAt(script, NEXT)).toEqual([])
      expect(script.dropped.filter(({ line }) => line === NEXT)).toEqual([
        { line: NEXT, text, reason: 'unsupported', detail },
      ])
    },
  )
})

describe('a spread move', () => {
  /** The first event of a double's first line. */
  const firstOf = (text: string) => eventsAt(doublesScriptOf(text), DOUBLES_NEXT)[0]

  it('names each Pokémon it hits, in the order of the log', () => {
    expect(firstOf('|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b')).toEqual({
      kind: 'move',
      line: DOUBLES_NEXT,
      user: DUGTRIO,
      move: 'Rock Slide',
      target: TYRANITAR,
      spread: [TYRANITAR, ZAPDOS],
    })
  })

  it('names the ally it hits', () => {
    const quake = '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[spread] p1b,p2a'

    expect(firstOf(quake)).toMatchObject({ spread: [SKARMORY, TYRANITAR] })
  })

  // Scene: Zapdos is immune to Earthquake, and the others stand behind Protect.
  it('names nobody when it hits nobody', () => {
    const quake = '|move|p1a: Dugtrio|Earthquake|p2a: Tyranitar|[spread] '

    expect(firstOf(quake)).toHaveProperty('spread', [])
  })

  it('differs from a move at one target, which names no spread', () => {
    const slide = firstOf('|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar')

    expect(slide).toMatchObject({ kind: 'move', target: TYRANITAR })
    expect(slide).not.toHaveProperty('spread')
  })

  // Showdown's `attrLastMove` writes the keyword onto a move's `-anim` line when that came last.
  it('names them on the line of its animation alone, too', () => {
    const anim = '|-anim|p1a: Dugtrio|Razor Wind|p2a: Tyranitar|[spread] p2a,p2b'

    expect(firstOf(anim)).toMatchObject({ kind: 'anim', spread: [TYRANITAR, ZAPDOS] })
  })
})

describe('an effect of one turn in a double', () => {
  it('names the ally whose Helping Hand it is', () => {
    const script = doublesScriptOf('|-singleturn|p1a: Dugtrio|Helping Hand|[of] p1b: Skarmory')

    expect(eventsAt(script, DOUBLES_NEXT)).toEqual([
      {
        kind: 'singleTurn',
        line: DOUBLES_NEXT,
        who: DUGTRIO,
        effect: { name: 'Helping Hand' },
        source: SKARMORY,
      },
    ])
  })
})

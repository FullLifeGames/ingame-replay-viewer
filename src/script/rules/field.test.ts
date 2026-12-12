// The rules for the field conditions that start and end on the whole field (#131, #171): the four
// terrains, the three rooms and Gravity have a rule; the rest stay unsupported by name.
import { describe, expect, it } from 'vitest'

import { eventsAt, eventsFrom, gen7ScriptOf, NEXT } from '../testing'

const TAPU_KOKO = { side: 'near', index: 1 } as const

/** Tapu Koko in for Dugtrio, then `lines` from `NEXT + 1` on. */
const fieldScriptOf = (...lines: string[]) =>
  gen7ScriptOf('|switch|p1a: Tapu Koko|Tapu Koko|100/100', ...lines)

const droppedFrom = (script: ReturnType<typeof gen7ScriptOf>, line: number) =>
  script.dropped.filter((drop) => drop.line >= line)

const NO_RULE =
  'a field condition other than a terrain, a room or Gravity, which the viewer does not show yet'

describe('the terrain rules', () => {
  it('reads a terrain an ability starts, with the ability and its holder', () => {
    const script = fieldScriptOf(
      '|-fieldstart|move: Electric Terrain|[from] ability: Electric Surge|[of] p1a: Tapu Koko',
    )

    expect(droppedFrom(script, NEXT + 1)).toEqual([])
    expect(eventsAt(script, NEXT + 1)).toEqual([
      {
        kind: 'fieldStart',
        line: NEXT + 1,
        condition: { kind: 'move', name: 'Electric Terrain' },
        cause: { kind: 'ability', name: 'Electric Surge' },
        source: TAPU_KOKO,
      },
    ])
  })

  it('reads a terrain its move starts, with no cause', () => {
    const script = fieldScriptOf(
      '|move|p1a: Tapu Koko|Electric Terrain|p1a: Tapu Koko',
      '|-fieldstart|move: Electric Terrain',
    )

    expect(droppedFrom(script, NEXT + 1)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toEqual([
      { kind: 'fieldStart', line: NEXT + 2, condition: { kind: 'move', name: 'Electric Terrain' } },
    ])
  })

  it('reads the end of a terrain, named with its move or without', () => {
    const script = fieldScriptOf('|-fieldend|move: Electric Terrain', '|-fieldend|Misty Terrain')

    expect(droppedFrom(script, NEXT + 1)).toEqual([])
    expect(eventsAt(script, NEXT + 1)).toEqual([
      { kind: 'fieldEnd', line: NEXT + 1, condition: { kind: 'move', name: 'Electric Terrain' } },
    ])
    expect(eventsAt(script, NEXT + 2)).toEqual([
      { kind: 'fieldEnd', line: NEXT + 2, condition: { name: 'Misty Terrain' } },
    ])
  })

  // #171: the rooms and Gravity show; the sports, which Gen 6 and later log on the field, wait.
  it('keeps the start and end of another field condition unsupported', () => {
    const script = fieldScriptOf(
      '|-fieldstart|move: Mud Sport|[of] p1a: Tapu Koko',
      '|-fieldend|move: Water Sport',
    )

    expect(eventsAt(script, NEXT + 1)).toEqual([])
    expect(droppedFrom(script, NEXT + 1)).toMatchObject([
      { line: NEXT + 1, reason: 'unsupported', detail: NO_RULE },
      { line: NEXT + 2, reason: 'unsupported', detail: NO_RULE },
    ])
  })
})

// #171: Trick Room, Gravity, Magic Room and Wonder Room, which Gen 4 and later log.
describe('the rooms and Gravity', () => {
  it("reads Trick Room's start with its user, and its end", () => {
    const script = fieldScriptOf(
      '|move|p1a: Tapu Koko|Trick Room|p1a: Tapu Koko',
      '|-fieldstart|move: Trick Room|[of] p1a: Tapu Koko',
      '|-fieldend|move: Trick Room',
    )

    expect(droppedFrom(script, NEXT + 1)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toEqual([
      {
        kind: 'fieldStart',
        line: NEXT + 2,
        condition: { kind: 'move', name: 'Trick Room' },
        source: TAPU_KOKO,
      },
    ])
    expect(eventsAt(script, NEXT + 3)).toEqual([
      { kind: 'fieldEnd', line: NEXT + 3, condition: { kind: 'move', name: 'Trick Room' } },
    ])
  })

  it("reads Magic Room's end with its user, as the simulator logs it", () => {
    const script = fieldScriptOf(
      '|-fieldstart|move: Magic Room|[of] p1a: Tapu Koko',
      '|-fieldend|move: Magic Room|[of] p1a: Tapu Koko',
    )

    expect(droppedFrom(script, NEXT + 1)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toEqual([
      {
        kind: 'fieldEnd',
        line: NEXT + 2,
        condition: { kind: 'move', name: 'Magic Room' },
        source: TAPU_KOKO,
      },
    ])
  })

  it.each(['Gravity', 'Wonder Room'])('reads the start and end of %s', (name) => {
    const script = fieldScriptOf(`|-fieldstart|move: ${name}`, `|-fieldend|move: ${name}`)

    expect(droppedFrom(script, NEXT + 1)).toEqual([])
    expect(eventsFrom(script, NEXT + 1)).toEqual([
      { kind: 'fieldStart', line: NEXT + 1, condition: { kind: 'move', name } },
      { kind: 'fieldEnd', line: NEXT + 2, condition: { kind: 'move', name } },
    ])
  })
})

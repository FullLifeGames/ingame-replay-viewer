// The rules for the Z-Move lines of Gen 7 (#131): the Z-Power a Pokémon gathers, the Z-Move it
// uses, a status Z-Move's raises, and a Z-Move through protection.
import { describe, expect, it } from 'vitest'

import { eventsAt, gen7ScriptOf, NEXT } from '../testing'

const KYUREM = { side: 'near', index: 1 } as const
const VICTINI = { side: 'far', index: 1 } as const

/** Kyurem in for Dugtrio and Victini in for Tyranitar, then `lines` from `NEXT + 2` on. */
const zScriptOf = (...lines: string[]) =>
  gen7ScriptOf(
    '|switch|p1a: Kyurem|Kyurem|100/100',
    '|switch|p2a: Victini|Victini|100/100',
    ...lines,
  )

const droppedFrom = (script: ReturnType<typeof gen7ScriptOf>, line: number) =>
  script.dropped.filter((drop) => drop.line >= line)

describe('the Z-Move rules', () => {
  it('reads the Z-Power a Pokémon gathers before its Z-Move', () => {
    const script = zScriptOf('|-zpower|p1a: Kyurem')

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toEqual([{ kind: 'zPower', line: NEXT + 2, who: KYUREM }])
  })

  it('marks a damaging Z-Move by its [zeffect]', () => {
    const script = zScriptOf(
      '|-zpower|p1a: Kyurem',
      '|move|p1a: Kyurem|Subzero Slammer|p2a: Victini|[zeffect]',
    )

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 3)).toEqual([
      {
        kind: 'move',
        line: NEXT + 3,
        user: KYUREM,
        move: 'Subzero Slammer',
        target: VICTINI,
        zMove: true,
      },
    ])
  })

  it('names a status Z-Move by its base move, as @pkmn/client reads it', () => {
    const script = zScriptOf(
      '|-zpower|p2a: Victini',
      '|move|p2a: Victini|Z-Celebrate|p2a: Victini|[anim]Celebrate',
    )

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 3)).toEqual([
      {
        kind: 'move',
        line: NEXT + 3,
        user: VICTINI,
        move: 'Celebrate',
        target: VICTINI,
        anim: 'Celebrate',
        zMove: true,
      },
    ])
  })

  // Showdown marks only a damaging Z-Move that it used itself. Eevee's Z-Move is a status move,
  // and the Z-Move that a Z-Sleep Talk calls comes with no mark either.
  it.each([
    ['Extreme Evoboost', 'p1a: Kyurem|Extreme Evoboost|p1a: Kyurem'],
    ['Breakneck Blitz', 'p1a: Kyurem|Breakneck Blitz|p2a: Victini|[from] move: Sleep Talk'],
  ])('marks %s, a Z-Move that the log gives no [zeffect]', (move, line) => {
    const script = zScriptOf(`|move|${line}`)

    expect(eventsAt(script, NEXT + 2)).toMatchObject([{ kind: 'move', move, zMove: true }])
  })

  it('keeps a move whose name starts with Z- but names no move after it', () => {
    const script = zScriptOf('|move|p1a: Kyurem|Zen Headbutt|p2a: Victini')

    expect(eventsAt(script, NEXT + 2)).toEqual([
      { kind: 'move', line: NEXT + 2, user: KYUREM, move: 'Zen Headbutt', target: VICTINI },
    ])
  })

  it("marks a status Z-Move's raise by its [zeffect]", () => {
    const script = zScriptOf('|-boost|p2a: Victini|atk|1|[zeffect]')

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toEqual([
      { kind: 'statChange', line: NEXT + 2, who: VICTINI, stat: 'atk', stages: 1, zEffect: true },
    ])
  })

  it('reads a Z-Move through protection', () => {
    const script = zScriptOf('|-zbroken|p1a: Kyurem')

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toEqual([{ kind: 'zBroken', line: NEXT + 2, who: KYUREM }])
  })
})

// #171: Showdown's `runZPower` marks each Z effect of a status Z-Move by `[zeffect]`, and the heal
// a Z-Memento or a Z-Parting Shot leaves for the next Pokémon by its move as well.
describe('the Z effects other than raises (#171)', () => {
  it("marks a Z effect's heal", () => {
    const script = zScriptOf('|-heal|p1a: Kyurem|100/100|[zeffect]')

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toEqual([
      { kind: 'heal', line: NEXT + 2, who: KYUREM, hp: { hp: 100, max: 100 }, zEffect: true },
    ])
  })

  it('marks the heal a Z-Memento leaves for the next Pokémon, with its move', () => {
    const script = zScriptOf('|-heal|p2a: Victini|100/100|[from] move: Memento|[zeffect]')

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toMatchObject([
      { kind: 'heal', who: VICTINI, cause: { kind: 'move', name: 'Memento' }, zEffect: true },
    ])
  })

  it("marks a Z effect's Focus Energy", () => {
    const script = zScriptOf('|-start|p2a: Victini|move: Focus Energy|[zeffect]')

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toMatchObject([
      { kind: 'effectStart', who: VICTINI, effect: { name: 'Focus Energy' }, zEffect: true },
    ])
  })

  it("marks a Z effect's reset of the lowered stats", () => {
    const script = zScriptOf(
      '|-unboost|p2a: Victini|spe|1',
      '|-clearnegativeboost|p2a: Victini|[zeffect]',
    )

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 3)).toEqual([
      {
        kind: 'negativeStatReset',
        line: NEXT + 3,
        who: VICTINI,
        restored: { spe: 1 },
        zEffect: true,
      },
    ])
  })

  it("marks a Z effect's Follow Me", () => {
    const script = zScriptOf('|-singleturn|p2a: Victini|move: Follow Me|[zeffect]')

    expect(droppedFrom(script, NEXT + 2)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toMatchObject([
      { kind: 'singleTurn', who: VICTINI, effect: { name: 'Follow Me' }, zEffect: true },
    ])
  })
})

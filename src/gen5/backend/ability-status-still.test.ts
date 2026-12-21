import { describe, expect, it } from 'vitest'

import { doublesScriptOf, gen5ScriptOf, NEXT } from '../../script/testing.ts'
import { writeScript } from './moves.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// The invented battle of REPLAY_NUMBERS: Alice's Dugtrio, mon ID 40, at position 0 against Bob's
// Tyranitar, mon ID 10, at position 1. Where Synchronize's status fails on a Pokémon that has
// another one, Showdown marks the line of the move that set it off `[still]` and drops its target,
// although the game showed the move before it reached the ability (#224).
const move = (name: string) => `|move|p1a: Dugtrio|${name}||[still]`
const SYNCHRONIZE = '|-activate|p2a: Tyranitar|ability: Synchronize'

/** The commands of the move's line. */
function opened(...lines: string[]) {
  const { actions } = writeScript(gen5ScriptOf('|turn|1', ...lines), NUMBERS)
  return actions.flat().find((event) => event.line === NEXT + 1)?.commands
}

const animated = (name: string) => [
  { command: 'SC_MOVE_MSG', args: [40, gen5Move(name)] },
  { command: 'SC_MOVE_ANIM', args: [0, 1, gen5Move(name), expect.any(Number)] },
]

describe("a move that Showdown marks still for Synchronize's bare failure", () => {
  it("plays its animation at Synchronize's holder", () => {
    const commands = opened(
      move('Scald'),
      '|-damage|p2a: Tyranitar|73/100',
      '|-status|p2a: Tyranitar|brn',
      SYNCHRONIZE,
      '|-fail|p2a: Tyranitar',
    )
    expect(commands).toEqual(animated('Scald'))
  })

  it('plays a status move too', () => {
    const commands = opened(
      move('Will-O-Wisp'),
      '|-status|p2a: Tyranitar|brn',
      SYNCHRONIZE,
      '|-fail|p2a: Tyranitar',
    )
    expect(commands).toEqual(animated('Will-O-Wisp'))
  })

  it('keeps a move that failed itself without an animation', () => {
    expect(opened(move('Thunder Wave'), '|-fail|p1a: Dugtrio')).toHaveLength(1)
  })
})

// Scene: Dugtrio's Synchronize answers a Static or Flame Body that its own move touched. The holder
// has a status already, so the failure names Dugtrio, the move's user. The lines are those of
// @pkmn/sim with invented names.
const woken = (ability: string, status: string, at = 'p2a: Tyranitar') => [
  `|-status|p1a: Dugtrio|${status}|[from] ability: ${ability}|[of] ${at}`,
  '|-activate|p1a: Dugtrio|ability: Synchronize',
  '|-fail|p1a: Dugtrio',
]
const hit = (hp: number, at = 'p2a: Tyranitar') => `|-damage|${at}|${String(hp)}/100 tox`

/** Every command of the script and its unplayed lines. */
function written(script: ReturnType<typeof gen5ScriptOf>) {
  const { actions, fallbacks } = writeScript(script, NUMBERS)
  return {
    animations: actions
      .flat()
      .flatMap(({ commands }) => commands)
      .filter(({ command }) => command === 'SC_MOVE_ANIM')
      .map(({ args }) => args.slice(0, 3)),
    unplayed: fallbacks.filter(({ kind }) => kind === 'unplayed'),
  }
}

describe('a contact move whose user holds the Synchronize that fails', () => {
  it.each(['Static', 'Flame Body'])('is aimed at the holder of %s that it damaged', (ability) => {
    const { animations, unplayed } = written(
      gen5ScriptOf('|turn|1', move('Return'), hit(73), ...woken(ability, 'par')),
    )
    expect(animations).toEqual([[0, 1, gen5Move('Return')]])
    expect(unplayed).toEqual([])
  })

  it('is aimed at it at each hit of several', () => {
    const { animations, unplayed } = written(
      gen5ScriptOf(
        '|turn|1',
        move('Fury Swipes'),
        hit(95),
        ...woken('Static', 'par'),
        hit(90),
        hit(85),
        '|-hitcount|p2a: Tyranitar|3',
      ),
    )
    expect(animations).toEqual(Array(3).fill([0, 1, gen5Move('Fury Swipes')]))
    expect(unplayed).toEqual([])
  })

  it('is aimed at the second foe of a double', () => {
    const script = doublesScriptOf(
      '|turn|1',
      move('Return'),
      hit(73, 'p2b: Zapdos'),
      ...woken('Static', 'par', 'p2b: Zapdos'),
    )
    const { animations, unplayed } = written(script)
    // Dugtrio stands at position 1, Zapdos at 3 (replay.fixtures.ts).
    expect(animations).toEqual([[1, 3, gen5Move('Return')]])
    expect(unplayed).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'

import { doublePlayed } from './hit-item-testing.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// A spread status move (#225): ServerControl_ExecuteMove reserves the animation's place after the
// move's line and fills it once an effect took hold, so its look stands ahead of the targets'
// lines. A spread move that damages shows its look with its first hit (spread.ts). Dugtrio (mon ID
// 40) stands at position 1.
const DUGTRIO = { monId: 40, pos: 1 }

const look = (move: string) => ({
  command: 'SC_MOVE_ANIM',
  args: [DUGTRIO.pos, NUMBERS.battle.posNone, gen5Move(move), 0],
})
const moveLine = (move: string, spread: string) =>
  `|move|p1a: Dugtrio|${move}|p2a: Tyranitar|[spread] ${spread}`
const POISONED = ['|-status|p2a: Tyranitar|psn', '|-status|p2b: Zapdos|psn']

/** The commands of the move and its look, the first two. */
const opening = (...lines: string[]) => doublePlayed(...lines).commands.slice(0, 2)
const names = (...lines: string[]) => doublePlayed(...lines).commands.map(({ command }) => command)

describe('a spread status move', () => {
  it.each([
    ['Poison Gas', 'p2a,p2b', POISONED],
    ['Growl', 'p2a,p2b', ['|-unboost|p2a: Tyranitar|atk|1', '|-unboost|p2b: Zapdos|atk|1']],
    ['Poison Gas', 'p2b', ['|-miss|p1a: Dugtrio|p2a: Tyranitar', '|-status|p2b: Zapdos|psn']],
    ['Growl', 'p2b', ['|-activate|p2a: Tyranitar|move: Protect', '|-unboost|p2b: Zapdos|atk|1']],
  ])('shows the look of %s on %s', (move, spread, effects) => {
    expect(opening(moveLine(move, spread), ...effects)[1]).toEqual(look(move))
    expect(names(moveLine(move, spread), ...effects).filter((n) => n === 'SC_MOVE_ANIM')).toEqual([
      'SC_MOVE_ANIM',
    ])
  })

  it.each([
    [
      'misses both',
      'Poison Gas',
      '',
      ['|-miss|p1a: Dugtrio|p2a: Tyranitar', '|-miss|p1a: Dugtrio|p2b: Zapdos'],
    ],
    [
      'finds both at their limit',
      'Growl',
      'p2a,p2b',
      ['|-unboost|p2a: Tyranitar|atk|0', '|-unboost|p2b: Zapdos|atk|0'],
    ],
  ])('shows none where it %s', (_name, move, spread, effects) => {
    expect(names(moveLine(move, spread), ...effects)).not.toContain('SC_MOVE_ANIM')
  })
})

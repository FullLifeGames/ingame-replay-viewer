// A move that did nothing because its target is Dynamaxed (#259): Low Kick, Heavy Slam and Heat
// Crash, and Grass Knot, which names itself. Showdown logs a `-fail` on the move's user, and the
// pinned game runs `BattleScript_MoveBlockedByDynamax`.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { gen8SceneOf } from '../testing'

const COPPERAJAH = '|switch|p1a: Copperajah|Copperajah, L80, M|300/300'
const APPLETUN = '|switch|p2a: Appletun|Appletun, L86, F|100/100'

describe('a move that a Dynamax blocks (#259)', () => {
  it.each([
    ['Heavy Slam', '|-fail|p1a: Copperajah|Dynamax'],
    ['Low Kick', '|-fail|p1a: Copperajah|Dynamax'],
    ['Heat Crash', '|-fail|p1a: Copperajah|Dynamax'],
    ['Grass Knot', '|-fail|p1a: Copperajah|move: Grass Knot|[from] Dynamax'],
  ])("pauses and says the game's line for %s", (move, fail) => {
    const scene = gen8SceneOf(
      COPPERAJAH,
      APPLETUN,
      '|turn|3',
      '|-start|p2a: Appletun|Dynamax|',
      `|move|p1a: Copperajah|${move}|p2a: Appletun`,
      fail,
    )
    const steps = scene.steps.filter((_, index) => scene.lines[index] === NEXT + 5)
    expect(steps).toEqual([
      { op: 'pause', wait: 'short', lead: 0 },
      'The move was blocked by the power of Dynamax!',
    ])
  })
})

// Yawn's end (#203): the game has no line and no state of its own for it. `battle_end_turn.c` makes
// the target fall asleep, or the terrain block it, and the log's next line says which. So the
// silent end writes no instruction and lists no gap.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { streamOfLog } from '../testing'

/** The instructions and fallbacks of `lines`, without the END. */
function sceneOf(...lines: string[]) {
  const { instructions, fallbacks } = streamOfLog(...lines)
  return {
    steps: instructions.filter(({ line, instruction }) => line >= NEXT && instruction.op !== 'end'),
    fallbacks: fallbacks.filter(({ line }) => line >= NEXT),
  }
}

describe("Yawn's end", () => {
  // Scene: Tyranitar yawned a turn ago; now it falls asleep.
  it('writes nothing and lists no gap, and the sleep line after it prints', () => {
    const end = sceneOf('|-end|p2a: Tyranitar|move: Yawn|[silent]')
    expect(end.steps).toEqual([])
    expect(end.fallbacks).toEqual([])

    const asleep = sceneOf(
      '|-end|p2a: Tyranitar|move: Yawn|[silent]',
      '|-status|p2a: Tyranitar|slp|[from] move: Yawn',
    )
    expect(asleep.steps.map(({ instruction }) => instruction.op)).toContain('print')
    expect(asleep.fallbacks).toEqual([])
  })

  it('still lists a silent end of an effect the game has no state for', () => {
    const { fallbacks } = sceneOf('|-end|p1a: Dugtrio|perish3|[silent]')
    expect(fallbacks).toHaveLength(1)
  })
})

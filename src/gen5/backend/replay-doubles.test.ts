import { describe, expect, it } from 'vitest'

import { logLine } from '../../script/lines.ts'
import { DOUBLES_NEXT, doublesScriptOf, replayScript } from '../../script/testing.ts'
import { notShown } from './not-shown.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// Built once, outside the specs' time limit.
const VGC = 'gen5vgc2013-2715845058'
const DOUBLE = replayScript(VGC)

// Scene: a run script is handed the VGC 2013 test replay, a Gen 5 double (#167); the park starts
// a double for it and a single for a single.
describe('a Gen 5 replay of a double', () => {
  it('builds the doubles test replay with the style double', () => {
    expect(buildGen5Replay(DOUBLE, NUMBERS, VGC).style).toBe('double')
  })

  it('gives a single the style single', () => {
    const single = replayScript('gen5ou-2718717830')
    expect(buildGen5Replay(single, NUMBERS, 'gen5ou-2718717830').style).toBe('single')
  })

  // Scene: Dugtrio's Ally Switch swaps it with Skarmory; the game would hold each at the other's
  // place, so the build stops before any block (lane plan D9).
  it('refuses Ally Switch by name, at its log line', () => {
    const script = doublesScriptOf(
      '|turn|1',
      '|move|p1a: Dugtrio|Ally Switch|p1a: Dugtrio',
      '|swap|p1a: Dugtrio|1|[from] move: Ally Switch',
    )
    expect(() => buildGen5Replay(script, NUMBERS, 'gen5doublesou-1')).toThrow(
      new Error(`${logLine(DOUBLES_NEXT + 2)}: Black 2 does not play Ally Switch yet`),
    )
  })
})

// Scene: the run of the doubles test replay logs what does not show (#167). Its spread moves,
// Helping Hand and the removals before a spread's hit play; Bullet Seed's two hits wait as
// several hits, since its knock-out puts the faint before the count (multi-hit.ts, #162). The
// three lines its hits took into themselves count as damage beside the two hits (#195, plan D9).
describe('the not-shown list of the doubles test replay', () => {
  it('lists the several hits alone among the unplayed events', () => {
    const { fallbacks } = buildGen5Replay(DOUBLE, NUMBERS, VGC)
    expect(notShown(fallbacks).unplayed).toEqual({ move: 1, damage: 5, hitCount: 1 })
  })
})

import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { logLine } from '../../script/lines.ts'
import { DOUBLES_NEXT, doublesScriptOf, replayScript } from '../../script/testing.ts'
import { notShown } from './not-shown.ts'
import { battleState } from './battle-state.ts'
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

// Scene (R46): Bob's disguised Zoroark faints on the left as Dragonite, then Weezing on the right;
// Alice's move finds both places empty and names "p2: Zoroark". Showdown aims at the first empty
// place, so the game's target is the far side's left position, where Dragonite stood (#199).
describe('a move at two empty places of a double', () => {
  const LOG = [
    '|gen|5',
    '|gametype|doubles',
    '|player|p1|Alice|1|',
    '|player|p2|Bob|2|',
    '|teamsize|p1|2',
    '|teamsize|p2|2',
    '|start',
    '|switch|p1a: Regice|Regice|100/100',
    '|switch|p1b: Steelix|Steelix, M|100/100',
    '|switch|p2a: Dragonite|Dragonite, M|100/100',
    '|switch|p2b: Weezing|Weezing, M|100/100',
    '|faint|p2a: Dragonite',
    '|faint|p2b: Weezing',
    '|move|p1b: Steelix|Ice Beam|p2: Zoroark|[notarget]',
  ]

  it('aims at the far side’s left position', () => {
    const script = buildBattleScript(LOG.join('\n'))
    const state = battleState(script, NUMBERS.battle)
    const left = state.inPlace({ side: 'far', index: 0 })
    for (const event of script.events) if (event.kind === 'faint') state.follow(event)
    const move = script.events.find((event) => event.kind === 'move')
    const target = move?.kind === 'move' ? move.target : undefined

    expect(target && state.inPlace(state.targetOf(target))).toEqual(left)
  })
})

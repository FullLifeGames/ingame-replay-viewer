import { describe, expect, it } from 'vitest'

import type { ReplayProgress } from '../../gen5/hook'
import { panelLines } from './panel'
import type { Picked } from './replay-pick'
import { CHOICE, ID, LOADED } from './replay-player-testing'

const PICKED: Picked = {
  choice: CHOICE,
  near: 'p1',
  loaded: { ...LOADED, players: { near: 'Alice', far: 'Bob' }, ratings: { near: 1289 } },
}
const PROGRESS: ReplayProgress = {
  phase: 'play',
  replay: ID,
  near: 'p1',
  turn: 7,
  block: 20,
  blocks: 59,
}

// Scene: the panel beside the game names both players, their ratings and the turn (#220).
describe('panelLines', () => {
  it('names both players with their ratings, and no turn before the start', () => {
    expect(panelLines(PICKED, undefined, false)).toEqual({
      far: 'Far side: Bob',
      near: 'Near side: Alice (1289)',
      turn: '',
    })
  })

  it('says the turn of the progress', () => {
    expect(panelLines(PICKED, PROGRESS, false)?.turn).toBe('Turn 7')
  })

  it('says the turn a jump goes to, before the battle has one too', () => {
    for (const other of [{ turn: 7 }, { turn: 0 }]) {
      const progress = { ...PROGRESS, ...other, going: 12 }
      expect(panelLines(PICKED, progress, false)?.turn).toBe('Going to turn 12')
    }
  })

  it('says no turn during the entry, or for another replay or side', () => {
    for (const other of [{ turn: 0 }, { replay: 'x' }, { near: 'p2' as const }]) {
      expect(panelLines(PICKED, { ...PROGRESS, ...other }, false)?.turn).toBe('')
    }
  })

  it('stays hidden with no replay and in live play', () => {
    expect(panelLines(undefined, undefined, false)).toBeUndefined()
    expect(panelLines(PICKED, PROGRESS, true)).toBeUndefined()
  })
})

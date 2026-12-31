import { describe, expect, it } from 'vitest'

import { ADAPTER_NUMBERS } from '../src/gen5/adapter.fixtures.ts'
import { ENTRY, ROUTINE } from '../src/gen5/direct-entry.fixtures.ts'
import { STAGE } from '../src/gen5/disc.fixtures.ts'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { answered } from '../src/gen5/replay-plan.ts'
import { scenerySteps } from '../src/gen5/scenery.ts'
import { SCENERY } from '../src/gen5/scenery.fixtures.ts'
import { ROOMY_NUMBERS } from './gen5-moment-room.fixtures.ts'
import {
  CLIENT_WORDS,
  lastPickSteps,
  PICK_LIMIT,
  pickProblems,
  changeFrames,
  changeProblems,
  changeRun,
  changeScenes,
  LEAST_CHANGES,
  partsOf,
  type SceneryReading,
  SETTLE,
} from './gen5-scenery-plan.ts'

const names = (count: number) => Array.from({ length: count }, (_, i) => `b${String(i + 1)}`)

// Scene: a run of 20 backgrounds in one battle (#273). The change must hold at the open menu, at
// the open move list, with an idle client and after played blocks, so each place gets its share.
describe('changeScenes', () => {
  it('keeps the last backgrounds for the places after the first menu', () => {
    expect(changeScenes(names(20), 3)).toEqual({
      first: names(14),
      moves: 'b15',
      idle: 'b16',
      after: ['b17', 'b18', 'b19'],
      last: 'b20',
    })
  })

  it('leaves the first menu one at least, for a single and for a double', () => {
    for (const style of ['single', 'double'] as const) {
      expect(changeScenes(names(LEAST_CHANGES), partsOf(style)).first.length).toBeGreaterThan(0)
    }
    expect(() => changeScenes(names(6), 3)).toThrow('too few backgrounds')
  })
})

describe('changeRun', () => {
  const numbers = {
    scenery: SCENERY,
    entry: ENTRY,
    stage: STAGE,
    adapter: ROOMY_NUMBERS.adapter,
  }
  const change = {
    adapter: 0x02134000,
    client: 0x02138000,
    style: 'single',
    background: 'castelia_city',
    disc: 'shown',
  } as const

  it('marks the scenery before the change and once it has settled', () => {
    const { steps, startFrame } = changeRun(numbers, ROUTINE.scenery, change, '03-menu')
    expect(steps).toEqual([
      { kind: 'mark', name: '03-menu-before' },
      ...scenerySteps(numbers, ROUTINE.scenery, change),
      { kind: 'wait', frames: SETTLE },
      { kind: 'mark', name: '03-menu-castelia_city' },
    ])
    expect(startFrame).toBe(0)
  })

  it("counts the change's own frames between its two marks", () => {
    const marks = [
      { name: '03-menu-before', frame: 1000 },
      { name: '03-menu-castelia_city', frame: 1000 + 41 + SETTLE },
    ]
    expect(changeFrames(marks)).toBe(41)
    expect(changeFrames(marks.slice(1))).toBeUndefined()
  })
})

// Scene: the battle must go on at the same place. Invented readings show what the run must catch.
describe('changeProblems', () => {
  const read: SceneryReading = {
    parties: { near: ['aa', 'bb'], far: ['cc'] },
    client: { cmdProc: '01', mainSeq: '02' },
  }

  it('passes two equal readings', () => {
    expect(changeProblems(read, structuredClone(read))).toEqual([])
  })

  it('names a Pokémon that differs by its side and its place', () => {
    const after = { ...read, parties: { near: ['aa', 'bc'], far: ['cc'] } }
    expect(changeProblems(read, after)).toEqual(['near party Pokémon 2 differs'])
    const gone = { ...read, parties: { near: ['aa', 'bb'], far: [] } }
    expect(changeProblems(read, gone)).toEqual(['far party Pokémon 1 differs'])
  })

  it('names a word of the client that the routine did not put back', () => {
    const after = { ...read, client: { cmdProc: '01', mainSeq: '03' } }
    expect(changeProblems(read, after)).toEqual(["the client's mainSeq differs"])
  })
})

// Scene: a menu that ignores every press must fail the run (#273), so the run waits for the
// client's answer and reads what it holds.
describe('the last pick', () => {
  const setup = { adapterNumbers: ADAPTER_NUMBERS, table: REPLAY_NUMBERS, adapter: 0x02134000 }

  it('presses A until the client answered, and no longer than the limit', () => {
    const [wait] = lastPickSteps(setup).filter((step) => step.kind === 'until')
    expect(wait).toMatchObject({ name: 'taken', checks: [answered(setup)], limit: PICK_LIMIT })
    expect(wait).toHaveProperty('mash.buttons', ['A'])
    expect(Number.isFinite(PICK_LIMIT)).toBe(true)
  })

  it('takes an answer with a move, beside a fainted Pokémon’s empty one too', () => {
    expect(pickProblems([{ kind: 'move', move: 7 }])).toEqual([])
    expect(pickProblems([{ kind: 'none' }, { kind: 'move', move: 7 }])).toEqual([])
  })

  it('names an answer with no move', () => {
    expect(pickProblems([])).toEqual(['the last menu gave no move'])
    expect(pickProblems([{ kind: 'switch', slot: 1, place: 0 }])).toEqual([
      'the last menu gave no move',
    ])
  })
})

describe('the words of the client around a change', () => {
  it('holds all three that the routine puts back', () => {
    expect([...CLIENT_WORDS].sort()).toEqual(['cmdProc', 'cmdSeq', 'mainSeq'])
  })
})

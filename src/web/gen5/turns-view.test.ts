// The Gen 5 page's turn row (#223), on a row of our own in place of the page's elements: what a
// press of Go says before the game starts, and when the row rests after a replay stopped.
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ReplayProgress } from '../../gen5/hook'
import type * as turnRow from '../turn-row'
import type { Picked } from './replay-pick'
import { WAITING } from './replay-words'
import { turnsView } from './turns-view'

const row = vi.hoisted(() => ({
  submit: undefined as ((event: { preventDefault: () => void }) => void) | undefined,
  on: false,
  field: '',
  max: undefined as number | undefined,
  at: undefined as { turn: number; last: number } | undefined,
}))

vi.mock('../turn-row', async (original) => ({
  ...(await original<typeof turnRow>()),
  findTurnRow: () => ({
    turnForm: {
      addEventListener: (_: string, listener: typeof row.submit) => {
        row.submit = listener
      },
    },
    previousTurn: { addEventListener: () => undefined },
    nextTurn: { addEventListener: () => undefined },
    enableTurn: (on = true) => {
      row.on = on
    },
    restSteps: (_: boolean, at?: { turn: number; last: number }) => {
      row.at = at
    },
    limitTurn: (last: number | undefined) => {
      row.max = last
    },
    typedTurn: () => ({ text: row.field, turn: row.field === '' ? undefined : Number(row.field) }),
    takeTurn: () => undefined,
    turnLine: () => undefined,
    sayPastEnd: () => undefined,
  }),
}))

const pick = (load: () => Promise<unknown> = () => Promise.resolve()) =>
  ({
    choice: { id: 'a', label: 'A', load },
    near: 'p1',
    loaded: { lastTurn: 20 },
  }) as unknown as Picked

const progress = (more: Partial<ReplayProgress>): ReplayProgress => ({
  ...{ phase: 'play', replay: 'a', near: 'p1', turn: 1, block: 0, blocks: 1 },
  ...more,
})

function setup() {
  const said: string[] = []
  const state: { progress?: ReplayProgress } = {}
  const went: number[] = []
  const view = turnsView(
    () => ({
      progress: () => state.progress,
      go: (turn) => {
        went.push(turn)
        return true
      },
      step: () => true,
    }),
    (line) => said.push(line),
  )
  const press = (turn: string) => {
    row.field = turn
    row.submit?.({ preventDefault: () => undefined })
  }
  const move = (more: Partial<ReplayProgress>) => {
    state.progress = progress(more)
    view.moved(state.progress)
  }
  return { view, said, went, press, move }
}

beforeEach(() => {
  row.on = false
  row.field = ''
  row.max = undefined
  row.at = undefined
})

describe('a press of Go before the dump', () => {
  it('says the line of a pick without a turn for turn 0', () => {
    const page = setup()
    page.view.picked(pick())
    page.press('0')
    expect(page.said).toEqual([WAITING])
  })
})

describe('the row after a replay stopped', () => {
  it('rests when it stopped before turn 1 stood', () => {
    const page = setup()
    page.view.picked(pick())
    page.move({ phase: 'failed' })
    expect(row.on).toBe(false)
  })

  it('stays on when a jump failed after turn 1 stood', () => {
    const page = setup()
    page.view.picked(pick())
    page.move({ phase: 'failed', stands: true })
    expect(row.on).toBe(true)
  })

  it('rests through a change of side, and takes the next replay as before the start', () => {
    const page = setup()
    const load = () => Promise.resolve()
    page.view.picked(pick(load))
    page.move({ phase: 'failed' })
    page.view.picked(pick(load))
    expect(row.on).toBe(false)
    page.view.picked(pick())
    expect(row.on).toBe(true)
    page.press('5')
    expect(page.said.at(-1)).toBe('Picked A, from turn 5. Pick your dump to play it.')
    expect(page.went).toEqual([])
  })

  it('is on again once another start loads', () => {
    const page = setup()
    page.view.picked(pick())
    page.move({ phase: 'failed' })
    page.move({ phase: 'loading' })
    expect(row.on).toBe(true)
  })
})

describe("the replay's last turn", () => {
  it('limits the field, and tells the steps which turn is on screen', () => {
    const { view, move } = setup()
    view.picked(pick())
    expect(row.max).toBe(20)
    move({ stands: true, turn: 3 })
    expect(row.at).toEqual({ turn: 3, last: 20 })
    // A jump on its way counts from the turn it goes to.
    move({ stands: true, turn: 3, going: 20 })
    expect(row.at).toEqual({ turn: 20, last: 20 })
    move({ stands: true, turn: 19, phase: 'ended' })
    expect(row.at).toEqual({ turn: 20, last: 20 })
    view.picked(undefined)
    expect(row.max).toBeUndefined()
  })
})

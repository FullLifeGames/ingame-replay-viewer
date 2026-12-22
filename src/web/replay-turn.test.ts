// What a pick knows about turns (#217): its last turn, the turn of its link, and what the viewer
// shows for them.
import { describe, expect, it } from 'vitest'

import replay994052 from '../../test/fixtures/replays/smogtours-gen3ou-994052.json'
import { turnsOf } from '../gen3/jump'
import { loadedFrom, pickedFrom, type PickView } from './pick-lines'
import { createReplayChoice, type ReplaySummary } from './replay-choice'
import { REPLAY_994052, STREAM_994052 } from './session-testing'

const LAST = turnsOf(STREAM_994052)
const load = (query: string) =>
  createReplayChoice(() => Promise.resolve(replay994052)).loadReplay(
    `smogtours-gen3ou-994052${query}`,
  )

describe('the turns of a pick', () => {
  it('knows its last turn and no turn of its own without a link', async () => {
    const summary = await createReplayChoice(() => Promise.reject(new Error('no'))).pickTestReplay(
      REPLAY_994052,
    )
    expect(summary).toMatchObject({ lastTurn: LAST })
    expect(summary?.turn).toBeUndefined()
  })

  it("holds the link's turn, past the end too", async () => {
    expect(await load('?turn=3')).toMatchObject({ turn: 3, lastTurn: LAST })
    expect(await load('?p2&t=999')).toMatchObject({ turn: 999, near: 'p2' })
  })
})

describe("the status line of a pick on a page that knows a link's turn", () => {
  const page = () => {
    const lines: string[] = []
    const view = {
      testReplay: { selectedIndex: 0 },
      status: (line: string) => lines.push(line),
      turnLine: (summary: ReplaySummary) =>
        summary.turn === undefined ? undefined : `turn ${String(summary.turn)}`,
    } as unknown as PickView
    return { view, lines }
  }

  it("takes the page's line for a turn, and its own without one", async () => {
    const { view, lines } = page()
    const linked = await load('?turn=3')
    const plain = await load('')
    for (const summary of [linked, plain]) {
      if (summary === undefined) throw new Error('no pick')
      loadedFrom(view)(summary)
      pickedFrom(view)(summary)
    }
    expect(lines.slice(0, 2)).toEqual(['turn 3', 'turn 3'])
    expect(lines[2]).toMatch(/^Picked .*Press Start to play it\.$/)
  })
})

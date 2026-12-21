// The button that watches the shown replay from the other side (#215): it shows the other side's
// summary, and starts the game again when the game holds the replay that was shown.
import { describe, expect, it } from 'vitest'

import { flipSides, type FlipGame } from './flip'
import { createReplayChoice, type ReplaySummary } from './replay-choice'
import { REPLAY_994052, REPLAY_994086 } from './session-testing'

const LABEL = 'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)'

/** A page with the replay `shown`, and a game that holds it or not. */
function page(holds: boolean) {
  const choice = createReplayChoice(() => Promise.reject(new Error('no fetch')))
  const shown: ReplaySummary[] = []
  const view = {
    shownReplay: () => shown.at(-1),
    showReplay: (summary: ReplaySummary) => shown.push(summary),
  }
  const starts: boolean[] = []
  const kept: (readonly [string, string])[] = []
  const game: FlipGame = {
    holds: () => holds,
    startAgain: async (turned) => {
      starts.push(await turned)
      return 'started again'
    },
    keep: (before, after) => {
      kept.push([before.near, after.near])
    },
  }
  const pick = async (replay = REPLAY_994052) => {
    const summary = await choice.pickTestReplay(replay)
    if (summary !== undefined) view.showReplay(summary)
  }
  const flip = () => flipSides(choice, view, game)
  return { choice, view, shown, starts, kept, pick, flip }
}

describe('watching from the other side', () => {
  it('does nothing before a replay is shown', async () => {
    const { flip, shown, starts } = page(false)
    expect(await flip()).toBeUndefined()
    expect(shown).toEqual([])
    expect(starts).toEqual([])
  })

  it('shows the other side and asks for Start, naming the near player', async () => {
    const { pick, flip, view, starts, kept } = page(false)
    await pick()
    expect(await flip()).toBe(`Picked ${LABEL}, seen from xXEricXx's side. Press Start to play it.`)
    expect(view.shownReplay()?.near).toBe('p2')
    expect(await flip()).toBe(
      `Picked ${LABEL}, seen from A Welcome Guest's side. Press Start to play it.`,
    )
    expect(view.shownReplay()?.near).toBe('p1')
    expect(starts).toEqual([])
    expect(kept).toEqual([
      ['p1', 'p2'],
      ['p2', 'p1'],
    ])
  })

  it('starts the game again when the game holds the shown replay', async () => {
    const { pick, flip, view, starts } = page(true)
    await pick()
    expect(await flip()).toBe('started again')
    expect(starts).toEqual([true])
    expect(view.shownReplay()?.near).toBe('p2')
  })

  it('starts nothing for a replay picked after the press', async () => {
    const { pick, flip, view, choice, starts } = page(true)
    await pick()
    const flipping = flip()
    const picking = choice.pickTestReplay(REPLAY_994086)
    await flipping
    await picking
    expect(starts).toEqual([false])
    // Neither the replay of the press turned nor the newer pick.
    expect(view.shownReplay()?.near).toBe('p1')
    expect((await choice.chosen())?.summary).toMatchObject({
      id: REPLAY_994086.id,
      near: 'p1',
    })
  })

  it.each([true, false])(
    'does nothing while a pick is on its way, with a game that holds the replay: %s',
    async (holds) => {
      const { pick, flip, view, choice, starts, kept } = page(holds)
      await pick()
      const picking = choice.pickTestReplay(REPLAY_994086)
      expect(await flip()).toBeUndefined()
      await picking
      expect(starts).toEqual([])
      expect(kept).toEqual([])
      expect(view.shownReplay()).toMatchObject({ id: REPLAY_994052.id, near: 'p1' })
      expect((await choice.chosen())?.summary.near).toBe('p1')
    },
  )
})

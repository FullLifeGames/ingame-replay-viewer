import { describe, expect, it } from 'vitest'

import type { ReplayProgress } from '../../gen5/hook'
import { BLOCKS, CHOICE, LOADED, MARKS, setup, stepOf } from './replay-player-testing'

/** The first block of a turn past 2, counted from 0. */
const LATER = LOADED.turns.findIndex((turn) => turn === 3)

// Scene: the panel shows the turn the game has reached, from the block in hand (#220).
describe('the progress’s turn and side', () => {
  it('holds no turn before the play, then the turn of the block in hand', async () => {
    const seen: ReplayProgress[] = []
    const page = setup({ moved: (progress) => seen.push(progress) })
    await page.player.start(CHOICE, '')
    expect(page.player.progress()).toMatchObject({ near: 'p1', turn: 0 })
    page.report.marks.push(...MARKS)
    page.end('done')
    expect(page.player.progress()).toMatchObject({ phase: 'play', turn: 1 })
    page.report.step = stepOf(page.plans[1], 'until', LOADED.replay.blocks[LATER]?.name ?? '')
    page.ticks.tick?.()
    expect(page.player.progress()).toMatchObject({ block: LATER + 1, turn: 3 })
    expect(seen.at(-1)).toEqual(page.player.progress())
    page.end('done')
    expect(page.player.progress()).toMatchObject({ block: BLOCKS, turn: LOADED.turns.at(-1) })
  })

  it('builds the replay with the side it was started with', async () => {
    const { player } = setup()
    await player.start(CHOICE, '', 'p2')
    expect(player.progress()).toMatchObject({ phase: 'entry', near: 'p2' })
  })
})

// What the Gen 5 page's player does with a press that cannot go where it asks (#223): a near client
// that is not found, turn 0 before turn 1 stands, and a start that failed.
import { describe, expect, it } from 'vitest'

import type { ReplayProgress } from '../../gen5/hook'
import { HP_BEFORE } from '../../gen5/replay-plan'
import { CHOICE, LABEL, LOADED, MARKS, playing, setup } from './replay-player-testing'
import { goingLine, noJumpLine } from './replay-words'

const noClient = {
  client: () => {
    throw new Error('no client')
  },
}

/** The blocks of the replay that a plan writes. */
const blocksOf = (steps: readonly { kind: string; name?: string }[] | undefined) => {
  const names = new Set(LOADED.replay.blocks.map((block) => block.name))
  return (steps ?? []).filter((step) => step.kind === 'write' && names.has(step.name ?? ''))
}

describe('a turn wished in a battle whose near client is not found', () => {
  it('plays the whole replay, takes the cover off and says why', async () => {
    const page = setup(noClient)
    await page.player.start(CHOICE, '')
    page.player.go(5)
    page.report.marks.push(...MARKS)
    page.end('done')
    expect(blocksOf(page.plans.at(-1)?.steps)).toHaveLength(LOADED.replay.blocks.length)
    expect(page.covered).toEqual(['draw', 'lift'])
    expect(page.said.at(-1)).toBe(noJumpLine('no client'))
    expect(page.player.progress()?.going).toBeUndefined()
    // The line stays until the next block, and no jump follows at turn 1.
    page.ticks.tick?.()
    expect(page.said.at(-1)).toBe(noJumpLine('no client'))
    page.reach(HP_BEFORE)
    await Promise.resolve()
    expect(page.plans.at(-1)?.from).toBeUndefined()
  })

  it('answers a press before turn 1 stands without a cover', async () => {
    const page = await playing('', noClient)
    const plans = page.plans.length
    page.report.status = 'queued'
    expect(page.player.go(5)).toBe(false)
    expect(page.said.at(-1)).toBe(noJumpLine('no client'))
    expect(page.covered).toEqual([])
    expect(page.plans).toHaveLength(plans)
  })
})

describe('turn 0 before turn 1 stands', () => {
  it('says that the game goes to the beginning', async () => {
    const page = setup()
    await page.player.start(CHOICE, '')
    page.player.go(5)
    page.player.go(0)
    expect(page.said.at(-1)).toBe(goingLine(LABEL, 0))
  })
})

describe('a start that failed', () => {
  it('reports it to the panel', async () => {
    const seen: ReplayProgress[] = []
    const page = setup({ moved: (progress) => seen.push(progress) })
    expect(await page.player.start(CHOICE, '?save=x')).toBe(false)
    expect(seen.at(-1)).toMatchObject({ phase: 'failed' })
    expect(seen.at(-1)?.stands).not.toBe(true)
  })
})

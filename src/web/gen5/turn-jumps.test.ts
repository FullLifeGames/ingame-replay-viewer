// The jumps to a turn on the Gen 5 page's player (#223), one scene for each case of a press: before
// turn 1 stands, during a jump, after the end, past the end, turn 0 and a jump that fails.
import { describe, expect, it } from 'vitest'

import type { RunPlan } from '../../gen5/hook'
import { AT_TURN } from '../../gen5/jump-run'
import run from '../../gen5/jump-run.ts?raw'
import { HP_BEFORE } from '../../gen5/replay-plan'
import kept from './kept-state.ts?raw'
import flip from './replay-flip.ts?raw'
import player from './replay-player.ts?raw'
import { goingText } from '../turn-lines'
import { BLOCKS, CHOICE, LABEL, LOADED, MARKS, playing, setup } from './replay-player-testing'
import load from './state-load.ts?raw'
import { endLine, goingLine, jumpFailedLine, noJumpLine, playingLine } from './replay-words'

const LAST = LOADED.lastTurn
/** The block of the replay at which `turn` begins. */
const blockOf = (turn: number) => LOADED.turns.indexOf(turn)

/** The names of a plan's write steps that are blocks of the replay or the catch-up. */
const writes = (plan: RunPlan | undefined) =>
  plan?.steps.flatMap((step) => (step.kind === 'write' ? [step.name] : [])) ?? []

/** The names of a plan's marks steps. */
const marksOf = (plan: RunPlan | undefined) =>
  plan?.steps.flatMap((step) => (step.kind === 'mark' ? [step.name] : [])) ?? []

/** The page whose state at turn 1 is kept, the play running. */
async function standing() {
  const page = await playing()
  page.report.status = 'running'
  page.reach(HP_BEFORE)
  return page
}

/** A page whose jump was pressed and whose run is queued. */
async function jumped(turn: number) {
  const page = await standing()
  expect(page.player.go(turn)).toBe(true)
  await Promise.resolve()
  return page
}

/** The first block of the replay that the queued jump plays once its turn stands. */
const firstAfter = (plan: RunPlan | undefined) => {
  const steps = plan?.steps ?? []
  const at = steps.findIndex((step) => step.kind === 'mark' && step.name === AT_TURN)
  return steps.slice(at).find((step) => step.kind === 'write')
}

describe('a jump to a turn', () => {
  it('has the turns and the last turn of the replay to go by', () => {
    expect(LAST).toBeGreaterThan(8)
    expect(blockOf(8)).toBeGreaterThan(0)
  })

  it('covers the game, loads the state at turn 1 and plays to the turn', async () => {
    const page = await jumped(8)
    const plan = page.plans.at(-1)
    expect(plan?.from).toBe(`${HP_BEFORE}:p1`)
    expect(page.covered).toEqual(['draw'])
    expect(page.coverWords).toEqual([goingText(8)])
    expect(firstAfter(plan)).toMatchObject({ name: LOADED.replay.blocks[blockOf(8)]?.name })
    expect(page.player.progress()).toMatchObject({ phase: 'play', going: 8, turn: 8 })
    expect(page.said.at(-1)).toBe(goingLine(LABEL, 8))
  })

  it('takes the cover off and names the turn once it stands', async () => {
    const page = await jumped(8)
    page.reach(AT_TURN)
    expect(page.covered).toEqual(['draw', 'lift'])
    expect(page.player.progress()).toMatchObject({ turn: 8, block: blockOf(8) })
    expect(page.player.progress()?.going).toBeUndefined()
    page.report.step = page.plans.at(-1)?.steps.findIndex((s) => s.kind === 'mark') ?? 0
    page.ticks.tick?.()
    expect(page.said.at(-1)).toContain(`from turn 8: block`)
    expect(page.said.at(-1)).not.toBe(playingLine(LABEL, blockOf(8), BLOCKS))
  })

  it('goes to turn 1 with no catch-up: the first block follows', async () => {
    const page = await jumped(1)
    const plan = page.plans.at(-1)
    expect(marksOf(plan)[0]).toBe(AT_TURN)
    expect(writes(plan)[0]).toBe(LOADED.replay.blocks[0]?.name)
  })

  it('goes to the last turn and on to the end line', async () => {
    const page = await jumped(LAST)
    expect(marksOf(page.plans.at(-1))).toContain('last-scene')
    page.reach(AT_TURN)
    page.end('done')
    expect(page.said.at(-1)).toBe(endLine(LOADED.end))
    expect(page.player.progress()).toMatchObject({ phase: 'ended', turn: LAST })
  })

  it('says a turn past the end and leaves the game playing', async () => {
    const page = await standing()
    page.ticks.tick?.()
    const plans = page.plans.length
    const line = `${LABEL} ends in turn ${String(LAST)}, so it has no turn 99.`
    expect(page.player.go(99)).toBe(false)
    expect(page.said.at(-1)).toBe(line)
    expect(page.plans).toHaveLength(plans)
    expect(page.covered).toEqual([])
    // The line stays until the next block.
    page.ticks.tick?.()
    expect(page.said.at(-1)).toBe(line)
  })
})

describe('a press before turn 1 stands', () => {
  it('keeps the newest turn under the cover and goes once it stands', async () => {
    const page = setup()
    await page.player.start(CHOICE, '')
    expect(page.player.go(5)).toBe(true)
    expect(page.player.progress()).toMatchObject({ phase: 'entry', going: 5 })
    expect(page.covered).toEqual(['draw'])
    expect(page.plans).toHaveLength(1)
    page.player.go(8)
    page.report.marks.push(...MARKS)
    page.end('done')
    // The opening alone, with no gap after the menu.
    expect(page.plans.at(-1)?.startAt).toBeUndefined()
    expect(marksOf(page.plans.at(-1))).toEqual([HP_BEFORE])
    page.end('done')
    expect(page.said).not.toContain(endLine(LOADED.end))
    page.reach(HP_BEFORE)
    await Promise.resolve()
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
    expect(firstAfter(page.plans.at(-1))).toMatchObject({
      name: LOADED.replay.blocks[blockOf(8)]?.name,
    })
  })

  it('swaps a play that waits for its frame for the opening alone', async () => {
    const page = await playing()
    page.report.status = 'queued'
    page.player.go(8)
    expect(page.plans.at(-1)?.startAt).toBeUndefined()
    expect(marksOf(page.plans.at(-1))).toEqual([HP_BEFORE])
  })

  it('has its steps rest until turn 1 stands', async () => {
    const page = await playing()
    expect(page.player.progress()?.stands).toBeUndefined()
    expect(page.player.step(1)).toBe(false)
    page.reach(HP_BEFORE)
    expect(page.player.progress()?.stands).toBe(true)
    expect(page.player.step(1)).toBe(true)
  })

  it('takes a press of 0 for the beginning, which the game plays already', async () => {
    const page = setup()
    await page.player.start(CHOICE, '')
    page.player.go(8)
    page.player.go(0)
    expect(page.covered.slice(-2)).toEqual(['lift', 'resume'])
    expect(page.player.progress()?.going).toBeUndefined()
    page.report.marks.push(...MARKS)
    page.end('done')
    expect(marksOf(page.plans.at(-1))).toContain('last-scene')
  })

  // The start's own line has taken the place of the press's by then.
  it('says where it goes once the game runs', async () => {
    const page = setup()
    await page.player.start(CHOICE, '')
    page.player.go(5)
    page.said.push('the start')
    page.player.started()
    expect(page.said.at(-1)).toBe(goingLine(LABEL, 5))
  })

  it('says nothing at the game’s start without a press', async () => {
    const page = setup()
    await page.player.start(CHOICE, '')
    const said = page.said.length
    page.player.started()
    expect(page.said).toHaveLength(said)
  })

  it('takes no press of a run queued from outside', async () => {
    const page = setup()
    page.report.status = 'queued'
    await page.player.start(CHOICE, '')
    expect(page.player.go(3)).toBe(false)
    expect(page.covered).toEqual([])
  })
})

describe('a press during a jump', () => {
  it('starts anew with the newer turn, and the old run no longer counts', async () => {
    const page = await jumped(8)
    page.player.go(3)
    // The old run stands at its turn while the cover's picture comes.
    page.reach(AT_TURN)
    expect(page.player.progress()?.going).toBe(3)
    await Promise.resolve()
    expect(firstAfter(page.plans.at(-1))).toMatchObject({
      name: LOADED.replay.blocks[blockOf(3)]?.name,
    })
  })

  // Both presses wait for the cover's picture.
  it('queues the newer press alone when two come before the run is queued', async () => {
    const page = await standing()
    const plans = page.plans.length
    page.player.go(8)
    page.player.step(1)
    expect(page.player.progress()?.going).toBe(9)
    await Promise.resolve()
    expect(page.plans).toHaveLength(plans + 1)
    expect(firstAfter(page.plans.at(-1))).toMatchObject({
      name: LOADED.replay.blocks[blockOf(9)]?.name,
    })
  })

  it('counts Next turn and Previous turn from the turn it goes to', async () => {
    const page = await jumped(8)
    page.player.step(1)
    expect(page.player.progress()?.going).toBe(9)
    page.player.step(-1)
    page.player.step(-1)
    expect(page.player.progress()?.going).toBe(7)
  })
})

describe('turn 0', () => {
  it('lets a game that EmulatorJS paused run on', async () => {
    const page = await jumped(8)
    page.reach(AT_TURN)
    page.covered.length = 0
    page.player.go(0)
    expect(page.covered).toContain('resume')
  })

  it('plays the opening again from the park, in sight', async () => {
    const page = await jumped(8)
    page.reach(AT_TURN)
    page.player.go(0)
    const again = page.plans.at(-1)
    expect(again?.from).toBe('park')
    expect(page.covered.filter((did) => did === 'draw')).toHaveLength(1)
    expect(page.player.progress()).toMatchObject({ phase: 'entry', stands: false })
    expect(page.endLines.at(-1)).toBe('')
    page.end('done')
    // Every block, with no gap.
    expect(page.plans.at(-1)?.startAt).toBeUndefined()
    expect(writes(page.plans.at(-1))).toContain(LOADED.replay.blocks.at(-1)?.name)
    expect(page.player.progress()?.phase).toBe('play')
  })

  it('is where Previous turn goes from turn 1', async () => {
    const page = await jumped(1)
    page.reach(AT_TURN)
    page.player.step(-1)
    expect(page.plans.at(-1)?.from).toBe('park')
  })
})

describe('after the end, a stop or a failed jump', () => {
  it('jumps after the end line, which leaves the page until the play ends again', async () => {
    const page = await standing()
    page.end('done')
    expect(page.endLines.at(-1)).toBe(endLine(LOADED.end))
    page.player.go(3)
    await Promise.resolve()
    expect(page.endLines.at(-1)).toBe('')
    expect(page.player.progress()?.phase).toBe('play')
  })

  it('jumps after a play that stopped', async () => {
    const page = await standing()
    page.end('failed', 'it stalled')
    expect(page.player.go(3)).toBe(true)
    await Promise.resolve()
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
  })

  it('takes the cover off a jump that fails, names the turn and the block, and allows another', async () => {
    const page = await jumped(8)
    const plan = page.plans.at(-1)
    page.report.step = plan?.steps.findIndex((step) => step.kind === 'write') ?? 0
    page.end('failed', 'it stalled')
    expect(page.covered).toEqual(['draw', 'lift'])
    expect(page.said.at(-1)).toBe(jumpFailedLine(8, 'j1', 'it stalled'))
    expect(page.player.progress()).toMatchObject({ phase: 'failed' })
    expect(page.player.progress()?.going).toBeUndefined()
    expect(page.player.go(3)).toBe(true)
  })

  it('says why the battle takes no jump, and plays it all the same', async () => {
    const page = await playing('', {
      client: () => {
        throw new Error('no client')
      },
    })
    page.reach(HP_BEFORE)
    page.player.go(3)
    await Promise.resolve()
    expect(page.said.at(-1)).toBe(noJumpLine('no client'))
  })
})

// Scene: the kept states hold the game's memory, so they stay in the page's own memory.
describe('the states of a jump', () => {
  it.each(Object.entries({ kept, load, run, flip, player }))(
    '%s stores and sends nothing',
    (_name, source) => {
      expect(source.length).toBeGreaterThan(0)
      expect(source).not.toMatch(
        /localStorage|sessionStorage|indexedDB|caches|fetch\(|XMLHttpRequest/,
      )
    },
  )
})

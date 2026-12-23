// A press back to a side whose turn 1 has stood (#223): its state is still there, so the press is a
// jump.
import { describe, expect, it } from 'vitest'

import { PARK } from '../../gen5/direct-takeover'
import type { RunPlan } from '../../gen5/hook'
import { AT_TURN } from '../../gen5/jump-run'
import { HP_BEFORE } from '../../gen5/replay-plan'
import {
  again,
  arrives,
  at,
  blockOf,
  LAST,
  settle,
  standing,
  stands,
  started,
} from './replay-flip-testing'
import { CHOICE, FILM_CHOICE, LABEL, LOADED } from './replay-player-testing'
import { goingLine } from './replay-words'

/** A page at turn 12 on the second side, so that turn 1 has stood on both; it stands on p2. */
async function bothStood() {
  const page = await at(12)
  await page.flip()
  await stands(page)
  page.reach(AT_TURN)
  return page
}

const fromPark = (page: { plans: RunPlan[] }) => page.plans.filter((plan) => plan.from === PARK)

// The state at turn 1 of each side stays, so a press back is a jump (#223).
describe('a flip back to a side that has stood', () => {
  it('loads that side’s state and never the park’s', async () => {
    const page = await bothStood()
    const queued = page.plans.length
    await page.flip()
    expect(page.plans).toHaveLength(queued + 1)
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(12))
    expect(page.said.at(-1)).toBe(goingLine(LABEL, 12))
    expect(page.player.progress()).toMatchObject({ near: 'p1', going: 12, stands: true })
    expect(page.shown.at(-1)).toMatchObject({ near: 'p1', loaded: LOADED })
    expect(page.kept.near).toBe('p1')
    page.reach(AT_TURN)
    expect(page.covered.at(-1)).toBe('lift')
    expect(page.player.progress()).toMatchObject({ near: 'p1', turn: 12 })
  })

  it('goes the same way to the second side again', async () => {
    const page = await bothStood()
    await page.flip()
    page.reach(AT_TURN)
    await page.flip()
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p2`)
    expect(fromPark(page)).toHaveLength(1)
  })

  it('takes two quick presses with one side kept back to it', async () => {
    const page = await at(12)
    await Promise.all([page.pick.flip(), page.pick.flip()])
    await settle()
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
    expect(fromPark(page)).toHaveLength(0)
    expect(page.player.progress()).toMatchObject({ near: 'p1', going: 12 })
  })

  it('comes back from the park’s road without it once a press back is made', async () => {
    const page = await at(12)
    await page.flip()
    await page.flip()
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(12))
  })

  it('goes through the park to a side that never stood', async () => {
    const page = await at(12)
    await page.flip()
    expect(page.plans.at(-1)?.from).toBe(PARK)
  })

  it('keeps the target of a jump on its way', async () => {
    const page = await bothStood()
    page.player.go(8)
    await settle()
    await page.flip()
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(8))
  })

  it('goes to the last turn after the end line', async () => {
    const page = await bothStood()
    page.end('done')
    await page.flip()
    expect(page.endLines.at(-1)).toBe('')
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(LAST))
  })

  it('lets a Go pressed right after the press win on the new side', async () => {
    const page = await bothStood()
    const queued = page.plans.length
    const flip = page.pick.flip()
    page.player.go(3)
    await flip
    await settle()
    expect(page.plans).toHaveLength(queued + 1)
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(3))
  })

  it('keeps both after turn 0', async () => {
    const page = await bothStood()
    page.player.go(0)
    page.entered()
    page.reach(HP_BEFORE)
    await settle()
    await page.flip()
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
  })

  it('plays the other opening in sight while turn 1 does not stand', async () => {
    const page = await bothStood()
    page.player.go(0)
    await page.flip()
    expect(page.plans.at(-1)).toEqual(again(LOADED))
  })

  // The state holds the stage as it was drawn, and the option is read at each change of side.
  it('goes through the park again once the disc option changed', async () => {
    let disc: 'hidden' | 'shown' = 'shown'
    const page = await standing(FILM_CHOICE, { disc: () => disc })
    await page.flip()
    await stands(page)
    page.reach(AT_TURN)
    disc = 'hidden'
    await page.flip()
    expect(page.plans.at(-1)?.from).toBe(PARK)
  })

  it('drops both at a new start', async () => {
    const page = await bothStood()
    // A run still queued would count as one from outside.
    page.report.status = 'done'
    await page.player.start(CHOICE, '', 'p1')
    page.reach(PARK)
    page.entered()
    page.reach(HP_BEFORE)
    await settle()
    await page.flip()
    expect(page.plans.at(-1)?.from).toBe(PARK)
  })
})

// EmulatorJS's pause stops the frames, so a press would seem to do nothing.
describe('a flip in sight', () => {
  it('lets a paused game run on', async () => {
    const page = await started()
    page.reach(PARK)
    page.entered()
    await page.flip()
    expect(page.covered).toContain('resume')
  })
})

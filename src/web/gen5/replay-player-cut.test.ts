// A log that ends right at a turn's line (#223), as an unfinished or a cut one does: that turn has no
// block, and the page still goes to it, before and after a flip.
import { describe, expect, it } from 'vitest'

import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import { AT_TURN } from '../../gen5/jump-run'
import { HP_BEFORE } from '../../gen5/replay-plan'
import { arrives, settle, standing, stands } from './replay-flip-testing'
import { loadReplay } from './replay-load'
import { CHOICE, NUMBERS } from './replay-player-testing'
import { endLine } from './replay-words'

const LINES = JSON_OF.log.split('\n')
const CUT_JSON = { ...JSON_OF, log: LINES.slice(0, LINES.indexOf('|turn|6') + 1).join('\n') }
const CUT = loadReplay(CUT_JSON, NUMBERS)
const CHOICE_CUT = { ...CHOICE, load: () => Promise.resolve(CUT_JSON) }

describe('a log that ends at a turn’s line', () => {
  it('has a last turn without a block', () => {
    expect(CUT.lastTurn).toBe(6)
    expect(CUT.turns.at(-1)).toBe(5)
  })

  it('goes to that turn, with the catch-up and then the end', async () => {
    const page = await standing(CHOICE_CUT)
    expect(page.player.go(6)).toBe(true)
    await settle()
    const plan = page.plans.at(-1)
    expect(plan?.from).toBe(`${HP_BEFORE}:p1`)
    expect(arrives(plan)).toBeUndefined()
    expect(plan?.steps.flatMap((step) => (step.kind === 'mark' ? [step.name] : []))).toContain(
      AT_TURN,
    )
    page.reach(AT_TURN)
    expect(page.player.progress()).toMatchObject({ turn: 6, block: CUT.replay.blocks.length })
    page.end('done')
    expect(page.said.at(-1)).toBe(endLine(CUT.end))
    expect(page.player.progress()).toMatchObject({ phase: 'ended', turn: 6 })
  })

  it('keeps that turn through a flip after the end', async () => {
    const page = await standing(CHOICE_CUT)
    page.player.go(6)
    await settle()
    page.reach(AT_TURN)
    page.end('done')
    await page.flip()
    await stands(page)
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p2`)
    page.reach(AT_TURN)
    expect(page.player.progress()).toMatchObject({ near: 'p2', turn: 6 })
  })
})

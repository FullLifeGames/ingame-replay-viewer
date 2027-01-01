// EmulatorJS's Restart during a replay, and the emulator's speed after a pick during a jump (#242).
import { describe, expect, it } from 'vitest'

import NEXT_JSON from '../../../test/fixtures/replays/gen3ou-2718507084.json'
import { PARK } from '../../gen5/direct-takeover'
import { AT_TURN } from '../../gen5/jump-run'
import { goingText } from '../turn-lines'
import { cover } from './cover'
import { setSpeed } from './jump-speed'
import { again, settle, standing, stands } from './replay-flip-testing'
import { loadReplay } from './replay-load'
import { CHOICE, LABEL, NUMBERS, playing, setup } from './replay-player-testing'
import { goingLine } from './replay-words'

const NEXT_ID = 'gen3ou-2718507084'
const NEXT = { id: NEXT_ID, label: `The replay ${NEXT_ID}`, load: () => Promise.resolve(NEXT_JSON) }
const NEXT_LOADED = loadReplay(NEXT_JSON, NUMBERS)

/** The page whose jump was pressed and whose run is queued. */
async function jumped(turn: number) {
  const page = await standing()
  page.player.go(turn)
  await settle()
  return page
}

describe('EmulatorJS’s Restart', () => {
  it('plays the replay from its beginning during the play', async () => {
    const page = await standing()
    expect(page.player.restart()).toBe(true)
    expect(page.plans.at(-1)?.from).toBe(PARK)
    expect(page.player.progress()).toMatchObject({ phase: 'entry', stands: false, turn: 0 })
    expect(page.said.at(-1)).toBe(goingLine(LABEL, 0))
  })

  it('drops a jump on its way and takes its cover off', async () => {
    const page = await jumped(8)
    page.covered.length = 0
    page.player.restart()
    expect(page.plans.at(-1)?.from).toBe(PARK)
    expect(page.covered).toEqual(['lift', 'resume'])
    expect(page.player.progress()?.going).toBeUndefined()
    // The dropped jump's turn counts for nothing.
    page.reach(AT_TURN)
    expect(page.player.progress()?.turn).toBe(0)
  })

  it('takes the end line off', async () => {
    const page = await standing()
    page.end('done')
    page.player.restart()
    expect(page.plans.at(-1)?.from).toBe(PARK)
    expect(page.endLines.at(-1)).toBe('')
  })

  it('lets a game that EmulatorJS paused run on', async () => {
    const page = await standing()
    page.covered.length = 0
    page.player.restart()
    expect(page.covered).toContain('resume')
  })

  it('lets an opening run on, without the turn that was wished', async () => {
    const page = setup()
    await page.player.start(CHOICE, '')
    page.player.go(8)
    const plans = page.plans.length
    expect(page.player.restart()).toBe(true)
    expect(page.plans).toHaveLength(plans)
    expect(page.player.progress()?.going).toBeUndefined()
    expect(page.covered.slice(-2)).toEqual(['lift', 'resume'])
  })

  it('plays from the park a replay that stopped before turn 1', async () => {
    const page = await playing()
    page.reach(PARK)
    page.end('failed', 'it stalled')
    expect(page.player.restart()).toBe(true)
    expect(page.plans.at(-1)?.from).toBe(PARK)
    expect(page.player.progress()).toMatchObject({ phase: 'entry' })
  })

  // A reset would leave the game at its title, with the page still naming the replay.
  it('does nothing for a replay that stopped with no state kept', async () => {
    const page = await playing()
    page.end('failed', 'it stalled')
    const plans = page.plans.length
    expect(page.player.restart()).toBe(true)
    expect(page.plans).toHaveLength(plans)
  })

  it('leaves the reset to EmulatorJS without a replay', async () => {
    const page = setup()
    expect(page.player.restart()).toBe(false)
    page.report.status = 'queued'
    await page.player.start(CHOICE, '')
    expect(page.player.restart()).toBe(false)
    expect(page.plans).toEqual([])
  })
})

// The choice of a replay opens at the park, so before it a reload is the one way on (#242).
describe('a replay that fails', () => {
  it('leaves the page stranded before the state at the park is kept', async () => {
    let stranded = 0
    const page = setup({ stranded: () => (stranded += 1) })
    await page.player.start(CHOICE, '')
    page.end('failed', 'it stalled')
    expect(stranded).toBe(1)
    const plans = page.plans.length
    page.player.restart()
    expect(page.plans).toHaveLength(plans)
  })

  it('does not once that state is kept', async () => {
    let stranded = 0
    const page = await playing('', { stranded: () => (stranded += 1) })
    page.reach(PARK)
    page.end('failed', 'it stalled')
    expect(stranded).toBe(0)
  })
})

// Another replay's link turn goes under a cover, which shows nothing of the one before (#242).
describe('a link’s turn of another replay', () => {
  /** The page with a real cover, whose picture is the number of the request. */
  async function covered() {
    const shown: string[] = []
    let pictures = 0
    const curtain = cover({
      runs: () => true,
      picture: () => Promise.resolve(Uint8Array.of(++pictures)),
      decode: (png) => Promise.resolve(png),
      show: (picture, words) => shown.push(picture ? 'picture' : words),
      say: (words) => shown.push(words),
      hide: () => shown.push('hide'),
      rush: () => undefined,
      calm: () => undefined,
      resume: () => undefined,
      repeat: () => () => undefined,
      wait: () => new Promise(() => undefined),
      drawn: (then) => {
        queueMicrotask(then)
      },
    })
    const page = await standing(CHOICE, { cover: curtain })
    return { page, shown }
  }

  it('takes a plain cover', async () => {
    const { page, shown } = await covered()
    await page.pick.pick({ ...NEXT, turn: 4 })
    await settle()
    expect(shown).toEqual([goingText(4), goingText(4)])
  })

  it('takes a plain cover in place of a jump’s picture', async () => {
    const { page, shown } = await covered()
    page.player.go(8)
    await settle()
    await page.pick.pick({ ...NEXT, turn: 4 })
    await settle()
    expect(shown.slice(0, 2)).toEqual(['picture', goingText(4)])
    expect(shown).not.toContain('hide')
    expect(shown.slice(2).filter((line) => line !== goingText(4))).toEqual([])
  })

  it('leaves a change of side of the same replay its picture', async () => {
    const { page, shown } = await covered()
    page.player.go(8)
    await settle()
    page.reach(AT_TURN)
    await settle()
    shown.length = 0
    await page.flip()
    expect(shown).toEqual(['picture'])
  })
})

// The pick lifts the cover by its own road, not by the turn that stands (#242).
describe('the emulator’s speed after a pick during a jump', () => {
  it('has the menu’s fast-forward back, and Restart plays the new replay', async () => {
    const core = { ratio: 3, on: 1 }
    const gameManager = {
      setFastForwardRatio: (ratio: number) => {
        core.ratio = ratio
      },
      toggleFastForward: (active: number) => {
        core.on = active
      },
    }
    const game = {
      gameManager,
      getSettingValue: () => '3.0',
      handleSpecialOptions: (_: string, value: string) => {
        gameManager.setFastForwardRatio(Number(value))
        gameManager.toggleFastForward(1)
      },
    }
    const curtain = cover({
      runs: () => true,
      picture: () => Promise.resolve(new Uint8Array(1)),
      decode: (png) => Promise.resolve(png),
      show: () => undefined,
      say: () => undefined,
      hide: () => undefined,
      rush: () => {
        setSpeed(game, true)
      },
      calm: () => {
        setSpeed(game, false)
      },
      resume: () => undefined,
      repeat: () => () => undefined,
      wait: () => new Promise(() => undefined),
      drawn: (then) => {
        then()
      },
    })
    const page = await standing(CHOICE, { cover: curtain })
    page.player.go(8)
    await settle()
    expect(core).toEqual({ ratio: 0, on: 1 })
    await page.pick.pick(NEXT)
    expect(core).toEqual({ ratio: 3, on: 1 })
    expect(page.player.restart()).toBe(true)
    await stands(page)
    expect(page.player.progress()).toMatchObject({ replay: NEXT.id })
    expect(page.player.restart()).toBe(true)
    expect(page.plans.at(-1)).toEqual(again(NEXT_LOADED))
  })
})

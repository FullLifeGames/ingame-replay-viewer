// "Watch from the other side" during a run (#223): one scene for each moment of a press that goes
// through the park. replay-flip-kept.test.ts holds the press back to a side that has stood.
import { describe, expect, it } from 'vitest'

import { PARK } from '../../gen5/direct-takeover'
import { AT_TURN } from '../../gen5/jump-run'
import { HP_BEFORE } from '../../gen5/replay-plan'
import { goingText } from '../turn-lines'
import {
  again,
  arrives,
  at,
  blockOf,
  LAST,
  OTHER,
  settle,
  standing,
  stands,
  started,
} from './replay-flip-testing'
import { loadReplay } from './replay-load'
import { CHOICE, FILM_CHOICE, LABEL, LOADED, NUMBERS } from './replay-player-testing'
import { endLine, goingLine, loadFailedLine } from './replay-words'

const rest = () => undefined

describe('the button during a run', () => {
  it('rests until the state at the park is kept', async () => {
    const page = await started()
    expect(page.kept.button).toBe(false)
    await page.flip()
    expect(page.plans).toHaveLength(1)
    expect(page.kept.near).toBe('p1')
    page.reach(PARK)
    expect(page.kept.button).toBe(true)
  })
})

describe('a flip at turn 12', () => {
  it('loads the park with the other side’s entry, under the cover', async () => {
    const page = await at(12)
    await page.flip()
    expect(page.plans.at(-1)).toEqual(again())
    expect(page.covered.at(-1)).toBe('draw')
    expect(page.coverWords.at(-1)).toBe(goingText(12))
    expect(page.said.at(-1)).toBe(goingLine(LABEL, 12))
    const progress = { near: 'p2', phase: 'entry', going: 12, stands: false }
    expect(page.player.progress()).toMatchObject(progress)
    // The names, the ratings and the list are the other side's, and the side is kept.
    expect(page.shown.at(-1)).toMatchObject({ near: 'p2', loaded: OTHER })
    expect(page.shown.at(-1)?.loaded.players.near).toBe(LOADED.players.far)
    expect(page.kept.near).toBe('p2')
  })

  it('arrives at turn 12 again', async () => {
    const page = await at(12)
    await page.flip()
    await stands(page)
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p2`)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(12))
    page.reach(AT_TURN)
    expect(page.covered.at(-1)).toBe('lift')
    expect(page.player.progress()).toMatchObject({ near: 'p2', turn: 12, stands: true })
    expect(page.player.progress()?.going).toBeUndefined()
  })
})

describe('a flip and a jump', () => {
  it('keeps the target of a jump on its way', async () => {
    const page = await standing()
    page.player.go(8)
    await settle()
    await page.flip()
    expect(page.player.progress()).toMatchObject({ near: 'p2', going: 8 })
    await stands(page)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(8))
  })

  it('goes to the turn of a jump pressed during the flip, on the new side', async () => {
    const page = await at(12)
    await page.flip()
    expect(page.player.go(3)).toBe(true)
    await stands(page)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(3))
    expect(page.player.progress()).toMatchObject({ near: 'p2', going: 3 })
  })

  it('takes a jump pressed while the other side still builds', async () => {
    const page = await at(12)
    const flip = page.pick.flip()
    page.player.go(3)
    await flip
    await settle()
    expect(page.plans.at(-1)).toEqual(again())
    expect(page.player.progress()).toMatchObject({ near: 'p2', going: 3 })
  })
})

// Scene: the other side is built before the browser has the cover's picture.
describe('a flip whose cover comes late', () => {
  async function late() {
    const shows: (() => void)[] = []
    const draw = () => new Promise<void>((shown) => shows.push(shown))
    const cover = { blank: rest, lift: rest, started: rest, resume: rest, draw }
    const page = await standing(CHOICE, { cover })
    const show = async () => {
      for (const shown of shows) shown()
      await settle()
    }
    // The press itself waits for the cover.
    const press = async () => {
      void page.pick.flip()
      await settle()
    }
    return { ...page, press, show, before: page.plans.length }
  }

  it('queues the other side’s entry once the cover is up', async () => {
    const page = await late()
    await page.press()
    expect(page.plans).toHaveLength(page.before)
    expect(page.player.progress()).toMatchObject({ near: 'p1' })
    await page.show()
    expect(page.plans.slice(page.before)).toEqual([again()])
    expect(page.player.progress()).toMatchObject({ near: 'p2' })
  })

  it('queues nothing for a press that a newer one overtook', async () => {
    const page = await late()
    await page.press()
    await page.press()
    await page.show()
    await page.show()
    expect(page.plans.slice(page.before)).toHaveLength(1)
    expect(page.player.progress()).toMatchObject({ near: 'p1' })
  })
})

// Scene: the other side's files come only after a second press has brought the first side back.
describe('a flip whose build comes late', () => {
  it('leaves the cover off once a newer press has arrived', async () => {
    let loads = 0
    const waiting: (() => void)[] = []
    const load = async () => {
      loads += 1
      // The pick and the start load it at once; the flip's load waits.
      if (loads > 2) await new Promise<void>((come) => waiting.push(come))
      return CHOICE.load()
    }
    const page = await standing({ ...CHOICE, load })
    void page.pick.flip()
    await settle()
    await page.flip()
    page.reach(AT_TURN)
    expect(page.covered.at(-1)).toBe('lift')
    expect(waiting).toHaveLength(1)
    for (const come of waiting) come()
    await settle()
    expect(page.covered.at(-1)).toBe('lift')
    expect(page.player.progress()).toMatchObject({ near: 'p1' })
  })
})

describe('turn 0 after a flip', () => {
  it('plays the other side’s opening again from the park', async () => {
    const page = await at(12)
    await page.flip()
    await stands(page)
    page.reach(AT_TURN)
    page.player.go(0)
    expect(page.plans.at(-1)).toEqual(again())
  })
})

describe('a flip in the opening', () => {
  it('ends on the first side after two quick presses', async () => {
    const page = await started()
    page.reach(PARK)
    page.entered()
    await Promise.all([page.pick.flip(), page.pick.flip()])
    await settle()
    expect(page.plans.at(-1)).toEqual(again(LOADED))
    expect(page.kept.near).toBe('p1')
    expect(page.player.progress()).toMatchObject({ near: 'p1' })
  })

  it('plays the other side’s opening in sight', async () => {
    const page = await started()
    page.reach(PARK)
    page.entered()
    await page.flip()
    expect(page.plans.at(-1)).toEqual(again())
    expect(page.covered).not.toContain('draw')
    expect(page.said.at(-1)).toBe(goingLine(LABEL, 0))
    page.entered()
    // Every block, with no gap after the menu.
    expect(page.plans.at(-1)?.startAt).toBeUndefined()
    const writes = page.plans.at(-1)?.steps.flatMap((s) => (s.kind === 'write' ? [s.name] : []))
    expect(writes).toContain(OTHER.replay.blocks.at(-1)?.name)
    const queued = page.plans.length
    page.reach(HP_BEFORE)
    await settle()
    expect(page.plans).toHaveLength(queued)
    expect(page.player.progress()).toMatchObject({ near: 'p2', stands: true })
  })
})

describe('a flip after the end line', () => {
  it('goes to the last turn, and the line leaves the page', async () => {
    const page = await standing()
    page.end('done')
    expect(page.endLines.at(-1)).toBe(endLine(LOADED.end))
    await page.flip()
    expect(page.endLines.at(-1)).toBe('')
    expect(page.player.progress()).toMatchObject({ going: LAST })
    await stands(page)
    expect(arrives(page.plans.at(-1))).toBe(blockOf(LAST))
  })
})

describe('a flip that does not build', () => {
  const failing = () => {
    let loads = 0
    const load = () => {
      loads += 1
      // The pick and the start load it; the flip's load fails.
      return loads > 2 ? Promise.reject(new Error('gone')) : CHOICE.load()
    }
    return { ...CHOICE, load }
  }

  it('keeps the running side and its run, takes the cover off and says why', async () => {
    const page = await standing(failing())
    page.player.go(8)
    await settle()
    page.reach(AT_TURN)
    const queued = page.plans.length
    await page.flip()
    expect(page.plans).toHaveLength(queued)
    expect(page.covered.at(-1)).toBe('lift')
    expect(page.said.at(-1)).toBe(loadFailedLine(LABEL, 'gone'))
    expect(page.kept.near).toBe('p1')
    expect(page.player.progress()).toMatchObject({ near: 'p1', phase: 'play' })
    expect(page.shown.at(-1)).toMatchObject({ near: 'p1' })
    // The line stays until the next block, and a jump still works.
    page.ticks.tick?.()
    expect(page.said.at(-1)).toBe(loadFailedLine(LABEL, 'gone'))
    expect(page.player.go(3)).toBe(true)
  })

  it('leaves the cover to a jump on its way', async () => {
    const page = await standing(failing())
    page.player.go(8)
    await settle()
    await page.flip()
    expect(page.covered).not.toContain('lift')
    page.reach(AT_TURN)
    expect(page.covered.at(-1)).toBe('lift')
  })
})

describe('the disc of a film set', () => {
  it('is read again at a flip', async () => {
    let disc: 'hidden' | 'shown' = 'hidden'
    const page = await standing(FILM_CHOICE, { disc: () => disc })
    disc = 'shown'
    await page.flip()
    const other = loadReplay(await FILM_CHOICE.load(), NUMBERS, 'p2')
    expect(page.plans.at(-1)).toEqual(again(other, 'shown'))
    expect(page.plans.at(-1)).not.toEqual(again(other, 'hidden'))
  })
})

// "Watch from the other side" during a run (#223): the pick and the player as main.ts joins them,
// one scene for each moment of a press.
import { describe, expect, it } from 'vitest'

import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import { ROUTINE } from '../../gen5/direct-entry.fixtures'
import { PARK } from '../../gen5/direct-takeover'
import type { RunPlan } from '../../gen5/hook'
import { AT_TURN } from '../../gen5/jump-run'
import { HP_BEFORE } from '../../gen5/replay-plan'
import { againRun, entryRun } from '../../gen5/replay-run'
import type { Player } from '../../script/types'
import { goingText } from '../turn-lines'
import { loadReplay } from './replay-load'
import { type Picked, replayPick } from './replay-pick'
import type { PlayerDeps } from './replay-player'
import { CHOICE, FILM_CHOICE, LABEL, LOADED, MARKS, NUMBERS, setup } from './replay-player-testing'
import { endLine, goingLine, loadFailedLine } from './replay-words'

const OTHER = loadReplay(JSON_OF, NUMBERS, 'p2')
const LAST = LOADED.lastTurn

/** The entry's part after the park, as the side of `loaded` plays it. */
const again = (loaded = OTHER, disc: 'hidden' | 'shown' = 'shown') =>
  againRun(entryRun(loaded.replay, NUMBERS, ROUTINE, { disc }).plan)

/** The name of the first block that a jump's run plays once its turn stands. */
const arrives = (plan: RunPlan | undefined) => {
  const steps = plan?.steps ?? []
  const at = steps.findIndex((step) => step.kind === 'mark' && step.name === AT_TURN)
  const step = steps.slice(at).find((next) => next.kind === 'write')
  return at < 0 || step?.kind !== 'write' ? undefined : step.name
}
const blockOf = (turn: number) => LOADED.replay.blocks[LOADED.turns.indexOf(turn)]?.name

/** The builds of the page's promises and of the cover's picture. */
const settle = () => new Promise<void>((done) => setTimeout(done))

/** The page after the pick of a replay and of the dump, its entry running. */
async function started(choice = CHOICE, more: Partial<PlayerDeps> = {}) {
  const shown: (Picked | undefined)[] = []
  const kept = { near: 'p1' as Player, button: false }
  const page = setup({
    turned: (near, loaded) => {
      pick.turned(near, loaded)
    },
    parked: () => {
      pick.open()
    },
    ...more,
  })
  const pick = replayPick({
    buildFiles: () => Promise.resolve({ numbers: NUMBERS }),
    near: {
      read: () => kept.near,
      set: (near) => {
        kept.near = near
      },
    },
    say: (line) => page.said.push(line),
    show: (picked) => shown.push(picked),
    flippable: (on) => {
      kept.button = on
    },
    busy: () => undefined,
    inRun: () => page.player.flip(),
  })
  await pick.pick(choice)
  pick.lock()
  await page.player.start(choice, '', pick.near())
  const flip = async () => {
    await pick.flip()
    await settle()
  }
  const entered = () => {
    page.report.marks.push(...MARKS)
    page.end('done')
  }
  return { ...page, pick, shown, kept, flip, entered }
}

/** The page whose state at turn 1 is kept, the play running. */
async function standing(choice = CHOICE, more: Partial<PlayerDeps> = {}) {
  const page = await started(choice, more)
  page.reach(PARK)
  page.entered()
  page.report.status = 'running'
  page.reach(HP_BEFORE)
  return page
}

/** A page that arrived at `turn` by a jump. */
async function at(turn: number) {
  const page = await standing()
  page.player.go(turn)
  await settle()
  page.reach(AT_TURN)
  return page
}

/** The flip's entry and opening end, and the jump to the turn is queued. */
async function stands(page: Awaited<ReturnType<typeof started>>) {
  page.entered()
  page.reach(HP_BEFORE)
  await settle()
}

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
    expect(page.plans.at(-1)?.from).toBe(HP_BEFORE)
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

  it('ends on the first side after two quick flips, at the same turn', async () => {
    const page = await at(12)
    const both = Promise.all([page.pick.flip(), page.pick.flip()])
    await both
    await settle()
    expect(page.plans.at(-1)).toEqual(again(LOADED))
    expect(page.kept.near).toBe('p1')
    expect(page.player.progress()).toMatchObject({ near: 'p1', going: 12 })
  })

  it('turns back with a second press after the first one took', async () => {
    const page = await at(12)
    await page.flip()
    await page.flip()
    expect(page.plans.at(-1)).toEqual(again(LOADED))
    expect(page.player.progress()).toMatchObject({ near: 'p1', going: 12 })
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

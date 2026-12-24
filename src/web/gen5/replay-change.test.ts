// Another replay during a run (#242): one scene for each moment of a pick. The state kept at the
// park carries the new replay's entry, and no state of the replay before may take part.
import { describe, expect, it } from 'vitest'

import NEXT_JSON from '../../../test/fixtures/replays/gen3ou-2718507084.json'
import THIRD_JSON from '../../../test/fixtures/replays/gen5randombattle-2732505880.json'
import { PARK } from '../../gen5/direct-takeover'
import { AT_TURN } from '../../gen5/jump-run'
import { HP_BEFORE } from '../../gen5/replay-plan'
import { goingText, pastEndLine } from '../turn-lines'
import { ownReplay } from './own-replay'
import { again, arrives, at, OTHER, settle, standing, stands, started } from './replay-flip-testing'
import { loadReplay } from './replay-load'
import { CHOICE, ID, LABEL, NUMBERS, setup } from './replay-player-testing'
import { generationLine, goingLine, loadFailedLine, WAITING } from './replay-words'

type Page = Awaited<ReturnType<typeof started>>

const choiceOf = (id: string, json: unknown) => ({
  id,
  label: `The replay ${id}`,
  load: () => Promise.resolve(json),
})
const NEXT = choiceOf('gen3ou-2718507084', NEXT_JSON)
const NEXT_LOADED = loadReplay(NEXT_JSON, NUMBERS)
const NEXT_OTHER = loadReplay(NEXT_JSON, NUMBERS, 'p2')
const THIRD = choiceOf('gen5randombattle-2732505880', THIRD_JSON)
const THIRD_LOADED = loadReplay(THIRD_JSON, NUMBERS)
const BROKEN = { ...NEXT, load: () => Promise.reject(new Error('gone')) }

/** A choice whose load waits until the spec lets it go. */
function slow(choice: typeof NEXT) {
  let go: () => void = () => undefined
  const gate = new Promise<void>((done) => {
    go = done
  })
  return { choice: { ...choice, load: () => gate.then(() => choice.load()) }, go }
}

const blockOfNext = (turn: number) =>
  NEXT_LOADED.replay.blocks[NEXT_LOADED.turns.indexOf(turn)]?.name

/** What a run in hand shows: its choice, its list, its side, its progress and its plans. */
const seen = (page: Page) => ({
  choice: page.pick.choice(),
  shown: page.shown.length,
  near: page.kept.near,
  progress: page.player.progress(),
  plans: page.plans.length,
})

describe('another replay during a run', () => {
  it('loads the park with the new replay’s entry, in sight', async () => {
    const page = await at(12)
    expect(await page.pick.pick(NEXT)).toBe(true)
    expect(page.plans.at(-1)).toEqual(again(NEXT_LOADED))
    expect(page.plans.at(-1)).not.toEqual(again(OTHER))
    expect(page.plans.at(-1)?.from).toBe(PARK)
    expect(page.said.at(-1)).toBe(goingLine(NEXT.label, 0))
    expect(page.covered.at(-1)).toBe('resume')
    expect(page.pick.choice()).toBe(NEXT)
    expect(page.shown.at(-1)).toMatchObject({ choice: NEXT, near: 'p1', loaded: NEXT_LOADED })
    const blocks = NEXT_LOADED.replay.blocks.length
    const progress = { replay: NEXT.id, near: 'p1', phase: 'entry', stands: false, blocks }
    expect(page.player.progress()).toMatchObject({ ...progress, turn: 0, block: 0 })
  })

  it('plays every block of the new replay after its opening', async () => {
    const page = await at(12)
    await page.pick.pick(NEXT)
    await stands(page)
    const writes = page.plans.at(-1)?.steps.flatMap((s) => (s.kind === 'write' ? [s.name] : []))
    expect(writes).toContain(NEXT_LOADED.replay.blocks.at(-1)?.name)
    expect(page.player.progress()).toMatchObject({ replay: NEXT.id, stands: true })
  })

  it('does nothing before the state at the park is kept', async () => {
    const page = await started()
    expect(page.player.change({ choice: NEXT, near: 'p1', loaded: NEXT_LOADED })).toBe(false)
    expect(page.plans).toHaveLength(1)
    expect(page.player.progress()).toMatchObject({ replay: ID })
  })
})

describe('the moment of the pick', () => {
  const moments: [string, () => Promise<Page>][] = [
    [
      'the opening',
      async () => {
        const page = await started()
        page.reach(PARK)
        return page
      },
    ],
    [
      'a jump on its way',
      async () => {
        const page = await standing()
        page.player.go(8)
        await settle()
        return page
      },
    ],
    [
      'the end line',
      async () => {
        const page = await standing()
        page.end('done')
        return page
      },
    ],
    [
      'a replay that stopped',
      async () => {
        const page = await standing()
        page.end('failed', 'stuck')
        return page
      },
    ],
  ]

  it.each(moments)('plays from the park after %s', async (_, reached) => {
    const page = await reached()
    await page.pick.pick(NEXT)
    expect(page.plans.at(-1)).toEqual(again(NEXT_LOADED))
    const { going, failed, phase } = page.player.progress() ?? {}
    expect({ going, failed, phase }).toEqual({ phase: 'entry' })
    // The jump and the marks of the replay before count for nothing.
    page.reach(AT_TURN)
    await settle()
    expect(page.plans.at(-1)).toEqual(again(NEXT_LOADED))
    await stands(page)
    expect(page.player.progress()).toMatchObject({ replay: NEXT.id, stands: true })
  })

  it('takes the end line off the page', async () => {
    const page = await standing()
    page.end('done')
    await page.pick.pick(NEXT)
    expect(page.endLines.at(-1)).toBe('')
  })
})

describe('two picks', () => {
  it('plays the newer one when the older builds longer', async () => {
    const page = await standing()
    const older = slow(NEXT)
    const first = page.pick.pick(older.choice)
    await page.pick.pick(THIRD)
    older.go()
    await first
    await settle()
    expect(page.plans.at(-1)).toEqual(again(THIRD_LOADED))
    expect(page.pick.choice()).toBe(THIRD)
    expect(page.shown.at(-1)).toMatchObject({ choice: THIRD })
  })

  it('plays the newer one during the older one’s opening', async () => {
    const page = await standing()
    await page.pick.pick(NEXT)
    await page.pick.pick(THIRD)
    expect(page.plans.at(-1)).toEqual(again(THIRD_LOADED))
  })
})

describe('the side button and a pick', () => {
  it('changes the side of the replay that runs while a pick builds', async () => {
    const page = await at(12)
    const next = slow(NEXT)
    const picking = page.pick.pick(next.choice)
    expect(page.pick.choice()?.id).toBe(ID)
    await page.flip()
    expect(page.plans.at(-1)).toEqual(again(OTHER))
    expect(page.shown.at(-1)).toMatchObject({ choice: { id: ID }, near: 'p2', loaded: OTHER })
    next.go()
    await picking
    // The side pressed meanwhile is the visitor's own, so the new replay keeps it.
    expect(page.plans.at(-1)).toEqual(again(NEXT_OTHER))
    expect(page.shown.at(-1)).toMatchObject({ choice: next.choice, near: 'p2' })
  })

  it('drops a side that still builds when the pick arrives', async () => {
    const page = await at(12)
    const old = page.plans.length
    const flip = page.pick.flip()
    expect(page.player.change({ choice: NEXT, near: 'p1', loaded: NEXT_LOADED })).toBe(true)
    await flip
    await settle()
    expect(page.plans).toHaveLength(old + 1)
    expect(page.plans.at(-1)).toEqual(again(NEXT_LOADED))
  })

  it('never loads a state of the replay before', async () => {
    const page = await at(12)
    await page.flip()
    await stands(page)
    page.reach(AT_TURN)
    // Turn 1 of the first replay has stood on both sides.
    await page.pick.pick(NEXT)
    const queued = page.plans.length
    expect(page.player.go(3)).toBe(true)
    await settle()
    expect(page.plans).toHaveLength(queued)
    await page.flip()
    expect(page.plans.at(-1)).toEqual(again(NEXT_LOADED))
    await stands(page)
    page.reach(AT_TURN)
    await page.flip()
    expect(page.plans.at(-1)).toEqual(again(NEXT_OTHER))
    // An opening that has begun carries on without a load.
    const loads = page.plans.slice(queued).flatMap(({ from }) => from ?? [])
    expect(loads).toEqual([PARK, `${HP_BEFORE}:p1`, PARK])
  })
})

describe('a link during a run', () => {
  /** The page's own loader, joined to the run as replay-controls.ts does it. */
  function loader(page: Page, json: unknown = NEXT_JSON) {
    return ownReplay({
      fetchJson: () => Promise.resolve(json),
      say: (line) => page.said.push(line),
      pick: page.pick.pick,
      taken: () => undefined,
      busy: () => undefined,
      running: page.pick.running,
    })
  }
  const link = (query = '') => `https://replay.pokemonshowdown.com/${NEXT.id}${query}`

  it('keeps its side and its turn', async () => {
    const page = await at(12)
    await loader(page).link(link('?p2&turn=4'))
    expect(page.plans.at(-1)).toEqual(again(NEXT_OTHER))
    expect(page.coverWords.at(-1)).toBe(goingText(4))
    expect(page.player.progress()).toMatchObject({ near: 'p2', going: 4 })
    // The side is the link's alone.
    expect([page.pick.near(), page.kept.near]).toEqual(['p2', 'p1'])
    await stands(page)
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p2`)
    expect(arrives(page.plans.at(-1))).toBe(blockOfNext(4))
  })

  it('says a turn past the end, and plays from the beginning', async () => {
    const page = await at(12)
    await loader(page).link(link('?turn=999'))
    const { label } = page.pick.choice() ?? { label: '' }
    expect(page.said.at(-1)).toBe(pastEndLine(label, 999, NEXT_LOADED.lastTurn))
    expect(page.plans.at(-1)).toEqual(again(NEXT_LOADED))
  })

  it('never says that the page waits for a dump', async () => {
    const page = await at(12)
    const from = page.said.length
    const own = loader(page)
    await own.link(link())
    expect(page.said.at(-1)).toBe(goingLine(page.pick.choice()?.label ?? '', 0))
    void own.link(link())
    own.drop()
    await page.pick.pick(THIRD)
    await page.pick.pick(BROKEN)
    await page.pick.pick(NEXT)
    expect(page.said.slice(from).filter((line) => line.includes(WAITING))).toEqual([])
  })

  it('leaves the run when its replay is of a later generation', async () => {
    const page = await at(12)
    const before = seen(page)
    await loader(page, { ...NEXT_JSON, log: '|gen|9\n|tier|[Gen 9] OU\n|turn|1' }).link(link())
    expect(page.said.at(-1)).toBe(generationLine(9))
    expect(seen(page)).toEqual(before)
  })
})

describe('a pick that brings no replay', () => {
  it('leaves the choice, the list, the side and the run', async () => {
    const page = await at(12)
    const before = seen(page)
    expect(await page.pick.pick(BROKEN)).toBe(false)
    expect(page.said.at(-1)).toBe(loadFailedLine(BROKEN.label, 'gone'))
    expect(seen(page)).toEqual(before)
    expect(page.kept.button).toBe(true)
    // The side button still works on the replay that runs.
    await page.flip()
    expect(page.plans.at(-1)).toEqual(again())
    expect(page.said.at(-1)).toBe(goingLine(LABEL, 12))
  })

  it('leaves them too when only the entry does not build', async () => {
    let fails = false
    const page = await standing(CHOICE, {
      disc: () => {
        if (fails) throw new Error('no entry')
        return 'shown'
      },
    })
    const before = seen(page)
    fails = true
    expect(await page.pick.pick(NEXT)).toBe(false)
    expect(page.said.at(-1)).toBe(loadFailedLine(NEXT.label, 'no entry'))
    expect(seen(page)).toEqual(before)
    fails = false
    page.player.go(3)
    await settle()
    expect(page.plans.at(-1)?.from).toBe(`${HP_BEFORE}:p1`)
  })

  it('leaves them at the pick of no replay', async () => {
    const page = await at(12)
    const before = seen(page)
    expect(await page.pick.pick(undefined)).toBe(false)
    expect(seen(page)).toEqual(before)
  })
})

// The start with "None", a run handed in from outside and the live page hold no replay, so the page
// has nothing to change (D9).
describe('a game that runs without a replay', () => {
  it('gives nothing back and takes no change', () => {
    let opened = 0
    const page = setup({ parked: () => (opened += 1) })
    page.reach(PARK)
    expect(opened).toBe(0)
    expect(page.player.change({ choice: NEXT, near: 'p1', loaded: NEXT_LOADED })).toBe(false)
    expect(page.plans).toEqual([])
  })
})

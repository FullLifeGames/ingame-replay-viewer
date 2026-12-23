import { describe, expect, it, vi } from 'vitest'

import JSON_OF from '../../../test/fixtures/replays/gen5ou-2718717830.json'
import type { Player } from '../../script/types'
import { type Picked, type PickDeps, replayPick } from './replay-pick'
import { CHOICE, ID, LABEL, NUMBERS } from './replay-player-testing'
import { loadFailedLine, WAITING } from './replay-words'

const NEAR_P1 = 'isolatedstar'
const NEAR_P2 = 'abc2158'

/** A pick's page: what it showed, said and keeps, and whether the button is on. */
function setup(more: Partial<PickDeps> = {}, kept: Player = 'p1') {
  const page = {
    shown: [] as (Picked | undefined)[],
    said: [] as string[],
    on: false,
    near: kept,
    busy: false,
  }
  const picker = replayPick({
    buildFiles: () => Promise.resolve({ numbers: NUMBERS }),
    near: {
      read: () => page.near,
      set: (near) => {
        page.near = near
      },
    },
    say: (line) => page.said.push(line),
    show: (picked) => page.shown.push(picked),
    flippable: (on) => {
      page.on = on
    },
    busy: (on) => {
      page.busy = on
    },
    ...more,
  })
  const near = () => page.shown.at(-1)?.loaded.players.near
  return { picker, page, near }
}

/** A choice whose load waits until the spec lets it go. */
function held(id = ID) {
  const waiting: (() => void)[] = []
  const load = () =>
    new Promise<unknown>((done) => {
      waiting.push(() => {
        done(JSON_OF)
      })
    })
  return { choice: { id, label: LABEL, load }, waiting }
}

// Scene: the visitor picks a test replay, then presses Watch from the other side (#220).
describe('replayPick', () => {
  it('loads a pick with the kept side', async () => {
    const { picker, page, near } = setup({}, 'p2')
    await picker.pick(CHOICE)
    expect(near()).toBe(NEAR_P2)
    expect(page.shown.at(-1)).toMatchObject({ choice: CHOICE, near: 'p2' })
    expect(page.on).toBe(true)
  })

  it('rebuilds the replay with the other side near, and keeps the choice', async () => {
    const { picker, page, near } = setup()
    await picker.pick(CHOICE)
    expect(near()).toBe(NEAR_P1)
    await picker.flip()
    expect(near()).toBe(NEAR_P2)
    expect(page.near).toBe('p2')
    await picker.pick(CHOICE)
    expect(near()).toBe(NEAR_P2)
  })

  // A link with `?p2` sets the side for that replay alone (#220).
  it("watches a link's replay from its side and leaves the kept choice", async () => {
    const { picker, page, near } = setup()
    await picker.pick({ ...CHOICE, near: 'p2' })
    expect([near(), picker.near(), page.near]).toEqual([NEAR_P2, 'p2', 'p1'])
    await picker.pick(CHOICE)
    expect(near()).toBe(NEAR_P1)
  })

  it("keeps the side of a press on a link's replay", async () => {
    const { picker, page, near } = setup()
    await picker.pick({ ...CHOICE, near: 'p2' })
    await picker.flip()
    expect([near(), picker.near(), page.near]).toEqual([NEAR_P1, 'p1', 'p1'])
    await picker.flip()
    expect([near(), page.near]).toEqual([NEAR_P2, 'p2'])
  })

  it("keeps a link's turn over a change of side", async () => {
    const { picker } = setup()
    await picker.pick({ ...CHOICE, turn: 4 })
    await picker.flip()
    expect(picker.choice()?.turn).toBe(4)
  })

  it('tells whether a pick shows, and which choice it holds', async () => {
    const { picker } = setup()
    expect(await picker.pick(CHOICE)).toBe(true)
    expect(picker.choice()).toBe(CHOICE)
    expect(await picker.pick({ ...CHOICE, load: () => Promise.resolve('no replay') })).toBe(false)
  })

  it('ends with the newest when a flip overtakes the first load', async () => {
    const { picker, page, near } = setup()
    const { choice, waiting } = held()
    const first = picker.pick(choice)
    expect(page.on).toBe(true)
    const flip = picker.flip()
    await Promise.resolve()
    waiting[1]?.()
    await flip
    waiting[0]?.()
    await first
    expect(near()).toBe(NEAR_P2)
    expect(page.shown).toHaveLength(1)
  })

  it('ends with the newest of two quick picks', async () => {
    const { picker, page } = setup()
    const slow = held()
    const first = picker.pick(slow.choice)
    await picker.pick(CHOICE)
    slow.waiting[0]?.()
    await first
    expect(page.shown.map((picked) => picked?.choice)).toEqual([CHOICE])
  })

  it('leaves no players and no button after a failed load, then recovers', async () => {
    const { picker, page } = setup()
    await picker.pick(CHOICE)
    await picker.pick({ ...CHOICE, load: () => Promise.resolve('no replay') })
    expect(page.shown.at(-1)).toBeUndefined()
    expect(page.on).toBe(false)
    expect(page.said).toEqual([loadFailedLine(LABEL, 'replay JSON is not an object')])
    await picker.pick(CHOICE)
    expect(page.said.at(-1)).toBe(WAITING)
  })

  it('says why the build files are missing', async () => {
    const problem = 'The server has no build/gen5/bw2.json.'
    const { picker, page } = setup({ buildFiles: () => Promise.resolve({ problem }) })
    await picker.pick(CHOICE)
    expect(page.said).toEqual([problem])
    expect(page.shown).toEqual([undefined])
  })

  it('shows nothing for the pick of no replay', async () => {
    const { picker, page } = setup()
    await picker.pick(CHOICE)
    await picker.pick(undefined)
    expect(page.shown.at(-1)).toBeUndefined()
    expect(page.on).toBe(false)
    await picker.flip()
    expect(page.near).toBe('p1')
  })

  // The pick of the dump starts the game although no replay shows; that start fails too.
  it('leaves the button off when a start fails after a failed load', async () => {
    const { picker, page } = setup()
    await picker.pick({ ...CHOICE, load: () => Promise.resolve('no replay') })
    picker.lock()
    picker.unlock()
    expect(page.on).toBe(false)
  })

  it('does nothing on a flip once the game starts, until the start fails', async () => {
    const { picker, page, near } = setup()
    await picker.pick(CHOICE)
    picker.lock()
    expect(page.on).toBe(false)
    await picker.flip()
    expect([near(), page.near, page.shown.length]).toEqual([NEAR_P1, 'p1', 1])
    picker.unlock()
    expect(page.on).toBe(true)
    await picker.flip()
    expect(near()).toBe(NEAR_P2)
  })
})

// Scene: the panel of the replay before must not read as current while the next builds (#220).
describe('replayPick, busy', () => {
  it('is busy while a pick builds and free when it shows', async () => {
    const { picker, page } = setup()
    const next = held()
    const picking = picker.pick(next.choice)
    expect(page.busy).toBe(true)
    await vi.waitFor(() => {
      expect(next.waiting).toHaveLength(1)
    })
    next.waiting[0]?.()
    await picking
    expect(page.busy).toBe(false)
  })

  it('stays busy for the newer build when an older one ends', async () => {
    const { picker, page } = setup()
    const [one, two] = [held(), held()]
    const first = picker.pick(one.choice)
    const second = picker.pick(two.choice)
    await vi.waitFor(() => {
      expect([one.waiting.length, two.waiting.length]).toEqual([1, 1])
    })
    one.waiting[0]?.()
    await new Promise((done) => setTimeout(done))
    expect(page.busy).toBe(true)
    // The overtaken pick answers as the newest one does, once that one is in.
    two.waiting[0]?.()
    await expect(Promise.all([first, second])).resolves.toEqual([true, true])
    expect(page.busy).toBe(false)
  })

  it('is free after a build that failed and after a pick of none', async () => {
    const { picker, page } = setup()
    await picker.pick({ ...CHOICE, load: () => Promise.reject(new Error('gone')) })
    expect(page.busy).toBe(false)
    void picker.pick(held().choice)
    await picker.pick(undefined)
    expect(page.busy).toBe(false)
  })
})

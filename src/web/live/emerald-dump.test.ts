import { describe, expect, it, vi } from 'vitest'

import { BUILDING_LINE } from '../status'
import { FetchError } from '../fetch'
import { DumpRefusal } from '../rom'
import type { Built } from '../wasm/run'
import { wireDump } from './emerald-dump'

const file = (name = 'dump.bin') => new File(['made up'], name)
const MODULE = { slot: {} } as Built
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

/** One build on its way, by its file. */
interface Work {
  readonly checked: (() => void) | undefined
  readonly done: (built: Built) => void
  readonly fails: (error: unknown) => void
}

/** The page's field and its room, with builds that end as the spec says. */
function page(inRoom = true) {
  const field = Object.assign(new EventTarget(), { files: [] as File[], blur: vi.fn() })
  const works = new Map<Blob, Work>()
  const build = (dump: Blob, checked?: () => void) =>
    new Promise<Built>((done, fails) => {
      works.set(dump, { checked, done, fails })
    })
  const view = { dump: field as unknown as HTMLInputElement, status: vi.fn(), failure: vi.fn() }
  let use: (file: File) => Promise<void> = () => Promise.reject(new Error('no room'))
  const room = {
    picked: vi.fn(),
    failed: vi.fn(),
    takeKept: (take: typeof use) => {
      use = take
    },
  }
  const built = vi.fn()
  wireDump({ view, build, built, room: inRoom ? room : undefined })
  const pick = (picked: File) => {
    field.files = [picked]
    field.dispatchEvent(new Event('change'))
    return picked
  }
  const work = (of: File) => {
    const found = works.get(of)
    if (found === undefined) throw new Error('the page builds nothing from this file')
    return found
  }
  return { view, room, built, pick, work, kept: (from: File) => use(from), field }
}

describe('the dump of Emerald in a tab of its own (#193)', () => {
  it('goes from the pick to the built game', async () => {
    const { view, built, pick, work, field } = page(false)
    const picked = pick(file())
    expect(view.status).toHaveBeenCalledExactlyOnceWith(BUILDING_LINE)
    work(picked).checked?.()
    work(picked).done(MODULE)
    await settled()
    expect(built).toHaveBeenCalledExactlyOnceWith(MODULE)
    expect(field.blur).toHaveBeenCalledOnce()
  })

  it('shows what a failed build says', async () => {
    const { view, built, pick, work } = page(false)
    const error = new DumpRefusal('another game')
    work(pick(file())).fails(error)
    await settled()
    expect(view.failure).toHaveBeenCalledExactlyOnceWith(error)
    expect(built).not.toHaveBeenCalled()
  })
})

describe('the game file of Emerald in the battle room (#248)', () => {
  it('is kept and joined on once it passed its check, before the build is through', async () => {
    const { room, built, pick, work } = page()
    const picked = pick(file())
    expect(room.picked).not.toHaveBeenCalled()
    work(picked).checked?.()
    expect(room.picked).toHaveBeenCalledExactlyOnceWith(picked)
    expect(built).not.toHaveBeenCalled()
    work(picked).done(MODULE)
    await settled()
    expect(built).toHaveBeenCalledOnce()
  })

  // Scene: the player picks a second file while the page still reads the first one.
  it('is the newest pick alone', async () => {
    const { room, built, view, pick, work } = page()
    const [first, second] = [pick(file('a')), pick(file('b'))]
    work(first).checked?.()
    expect(room.picked).not.toHaveBeenCalled()
    work(second).checked?.()
    expect(room.picked).toHaveBeenCalledExactlyOnceWith(second)
    work(first).fails(new Error('late'))
    await settled()
    expect([view.failure, room.failed, built].map(({ mock }) => mock.calls)).toEqual([[], [], []])
  })

  it('is asked for again when it is another game', async () => {
    const { room, view, pick, work, kept } = page()
    const error = new DumpRefusal('another game')
    work(pick(file())).fails(error)
    await settled()
    const held = file()
    const start = kept(held)
    work(held).fails(error)
    // It resolves without a pick, so the room deletes the kept file and asks (room-kept.ts).
    await expect(start).resolves.toBeUndefined()
    expect(room.picked).not.toHaveBeenCalled()
    expect(room.failed).not.toHaveBeenCalled()
    expect(view.failure).toHaveBeenCalledTimes(2)
  })

  it.each([true, false])(
    'stays kept when the patch does not load (checked: %s)',
    async (passed) => {
      const { room, kept, work } = page()
      const held = file()
      const start = kept(held)
      const error = new FetchError('no answer', 'https://play.example/a.bps', 404)
      if (passed) work(held).checked?.()
      work(held).fails(error)
      await expect(start).rejects.toBe(error)
      expect(room.failed).toHaveBeenCalledExactlyOnceWith(error)
    },
  )
})

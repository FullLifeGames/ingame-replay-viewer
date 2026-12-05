// The game the emulator page names after a failed pick (#69): the replay its last Start ran, until
// the core crashed or a Start took the game down. The page cannot tell END.
import { describe, expect, it } from 'vitest'

import { type PickView, showPick } from './pick-lines'
import type { VisitorLine } from './visitor'
import { BASE_FILE, OTHER_FILE, ready, world } from './session-testing'

/** 994052's replay label: the line names the game by it (#90). */
const PLAYED = 'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)'

/** A page that keeps the last visitor line the flow showed. */
function recordingView() {
  const lines: VisitorLine[] = []
  const view: PickView = {
    testReplay: { selectedIndex: 0 },
    showReplay: () => undefined,
    shownReplay: () => undefined,
    keepPick: () => undefined,
    restorePick: () => undefined,
    status: () => undefined,
    visitorLine: (shown) => lines.push(shown),
  }
  return { view, shown: () => lines.at(-1) }
}

describe('a failed pick on the emulator page', () => {
  // The page cannot tell END, so a game past its end counts as playing: the line says that the
  // emulator holds the replay, true before END and after it, and never that it plays on.
  it('says that the emulator holds the replay it runs', async () => {
    const { session } = world()
    await ready(session)
    await session.start()
    const { view, shown } = recordingView()
    await showPick(view, session.loadReplay('smogtours-gen3ou-1'), session)
    expect(shown()).toMatchObject({
      line: `Showdown has no replay with this ID. The emulator holds ${PLAYED}.`,
    })
    expect(shown()?.line).not.toContain('plays on')
  })

  it('names no game before the first Start', async () => {
    const { session } = world()
    await ready(session)
    const { view, shown } = recordingView()
    await showPick(view, session.loadReplay('smogtours-gen3ou-1'), session)
    expect(shown()).toMatchObject({ line: 'Showdown has no replay with this ID.' })
  })
})

describe("the session's game", () => {
  it('is the replay the last Start ran, through a Restart', async () => {
    const { session } = world()
    await ready(session)
    expect(session.playing()).toBeUndefined()
    await session.start()
    session.restart()
    expect(session.playing()).toEqual({ replay: PLAYED, tellsEnd: false })
  })

  it('is gone once the core crashed', async () => {
    const { session, crashNow } = world()
    await ready(session)
    await session.start()
    crashNow('The emulator crashed. Press Start to run the replay again.')
    expect(session.playing()).toBeUndefined()
  })

  // The adapter quits the running game before it loads the next ROM.
  it('is gone once the emulator refused the next ROM', async () => {
    const { session, log } = world()
    await ready(session)
    await session.start()
    log.refuseRun = true
    await expect(session.start()).rejects.toThrow()
    expect(session.playing()).toBeUndefined()
  })

  it('plays on when a Start fails before it reached the emulator', async () => {
    const { session } = world()
    await ready(session)
    await session.start()
    await expect(session.pickDump(OTHER_FILE)).rejects.toThrow()
    await expect(session.start()).rejects.toThrow()
    expect(session.playing()).toEqual({ replay: PLAYED, tellsEnd: false })
  })
})

// A failed pick's line names the pick Start plays only once Start would play it (#129).
describe("the session's dump", () => {
  it('is ready once the newest pick is patched', async () => {
    const { session } = world()
    expect(session.dumpReady()).toBe(false)
    const picked = session.pickDump(BASE_FILE)
    expect(session.dumpReady()).toBe(false)
    await picked
    expect(session.dumpReady()).toBe(true)
  })

  it('is not ready once the newest pick failed', async () => {
    const { session } = world()
    await session.pickDump(BASE_FILE)
    await expect(session.pickDump(OTHER_FILE)).rejects.toThrow()
    expect(session.dumpReady()).toBe(false)
  })

  it('is not ready while a newer pick is patched, nor after the older one ends', async () => {
    const { session } = world()
    await session.pickDump(BASE_FILE)
    const first = session.pickDump(BASE_FILE)
    const second = session.pickDump(OTHER_FILE).catch((error: unknown) => error)
    await first
    expect(session.dumpReady()).toBe(false)
    await second
    expect(session.dumpReady()).toBe(false)
  })
})

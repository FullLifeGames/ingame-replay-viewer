// A run on the page's own thread (#248): a module of one import and one loop stands for the game,
// so the browser's suspending API is the real one, and the frame, the grant and the channel are the
// page's own code over plain memory.
import { afterEach, describe, expect, it } from 'vitest'

import { FRAME_BYTES } from './frame'
import type { SoundSink } from './audio'
import { readFrame } from './frame-swap'
import type { FailedReport } from './failures'
import { appendPart, createLiveShared, readLiveMirror } from './live-channel'
import { gameLayouts } from './layouts'
import { type GameHost, startOnPage } from './own-thread'
import { fakePlace, type FakeGame, HELD, heldInstructions } from './own-thread-testing'
import { createShared, grant, readStatus, writePace } from './protocol'

const settle = async (turns = 40) => {
  for (let i = 0; i < turns; i++) await new Promise((done) => setTimeout(done))
}

let hosts: GameHost[] = []
afterEach(() => {
  for (const host of hosts) host.stop()
  hosts = []
})

/** A run of the fake game, with a live channel of 16 bytes. */
function started(
  does: { frame?: (frame: number, game: FakeGame) => void; import?: string } = {},
  sink?: SoundSink,
) {
  const buffers = { ...createShared(2, 'plain'), live: createLiveShared(16, 'plain') }
  const { start, load, games } = fakePlace(buffers, does)
  const host = startOnPage(start, gameLayouts(), load, sink)
  hosts.push(host)
  const failures: FailedReport[] = []
  host.watch((report) => failures.push(report))
  let over = false
  void host.ended.then(() => {
    over = true
  })
  return {
    host,
    control: new Int32Array(buffers.control),
    buffers,
    games,
    ended: () => over,
    failures,
  }
}

describe('a run on the page’s own thread (#248)', () => {
  it('shares no memory', () => {
    const { buffers } = started()
    for (const buffer of Object.values(buffers)) expect(buffer).toBeInstanceOf(ArrayBuffer)
  })

  it('hands over frame 1 and holds it until its grant', async () => {
    const { control, buffers, failures } = started()
    await settle()
    expect(readStatus(control).frame).toBe(1)
    const page = new Uint8ClampedArray(FRAME_BYTES)
    readFrame(control, buffers.frames, page)
    expect([...page.subarray(0, 4)]).toEqual([0xff, 0, 0, 0xff])
    expect(failures).toEqual([])
  })

  it('plays ten frames on a grant of ten and stands at the eleventh', async () => {
    const { control } = started()
    await settle()
    grant(control, 10)
    await settle()
    expect(readStatus(control).frame).toBe(11)
    await settle()
    expect(readStatus(control).frame).toBe(11)
  })

  it('hands each frame’s sound to the sink', async () => {
    const heard: number[] = []
    const { control, failures } = started({}, { push: (samples) => heard.push(samples.length) })
    writePace(control, '1x')
    await settle()
    grant(control, 2)
    await settle()
    expect(heard).toEqual([4, 4, 4])
    expect(failures).toEqual([])
  })

  it('takes a part of the live stream between two frames and mirrors the live block', async () => {
    const { control, buffers, games } = started()
    await settle()
    appendPart(buffers.live, Uint8Array.of(7, 8))
    const [game] = games
    if (game === undefined) throw new Error('no game started')
    expect(heldInstructions(game)).toEqual(HELD)
    grant(control, 1)
    await settle()
    expect(heldInstructions(game)).toEqual([...HELD, 7, 8])
    expect(readLiveMirror(buffers.live)).toMatchObject({ menu: 0, state: 'idle' })
  })

  it('ends the game on a stop while it waits, and says nothing more', async () => {
    const { host, control, ended, failures } = started()
    await settle()
    expect(ended()).toBe(false)
    host.stop()
    await settle()
    expect(ended()).toBe(true)
    grant(control, 5)
    await settle()
    expect(readStatus(control).frame).toBe(1)
    expect(failures).toEqual([])
  })

  it('plays no frame when the stop comes before the module is there', async () => {
    const { host, control } = started()
    host.stop()
    await settle()
    expect(readStatus(control).frame).toBe(0)
  })

  it('plays the next battle beside a stopped one', async () => {
    const first = started()
    await settle()
    first.host.stop()
    const second = started()
    await settle()
    grant(second.control, 3)
    await settle()
    expect(readStatus(second.control).frame).toBe(4)
    expect(readStatus(first.control).frame).toBe(1)
  })

  it('tells a game that stops as the worker does', async () => {
    const trap = (frame: number) => {
      if (frame === 3) throw new Error('unreachable')
    }
    const { control, failures } = started({ frame: trap })
    grant(control, undefined)
    await settle()
    expect(failures).toEqual([
      { type: 'failed', kind: 'stopped', line: 'The game stopped: unreachable' },
    ])
  })

  it('names a module that hands over its frames by another name', async () => {
    const { failures } = started({ import: 'Other' })
    await settle()
    expect(failures).toEqual([
      {
        type: 'failed',
        kind: 'instantiate',
        line:
          'The module did not instantiate: the module has no import env.IrvWasm_HandOverFrame, ' +
          'so the page cannot hold its frames',
      },
    ])
  })
})

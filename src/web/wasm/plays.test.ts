// The viewer's presses that start a run (#35, #215), with a fake run in place of the worker: a
// change of side starts a run that plays over again, leaves a finished one to Restart, and does
// nothing while a pick is on its way.
import { beforeEach, describe, expect, it, vi } from 'vitest'

import replay994052 from '../../../test/fixtures/replays/smogtours-gen3ou-994052.json'
import replay994176 from '../../../test/fixtures/replays/smogtours-gen3ou-994176.json'
import { readReplay } from '../../script/replay'
import { dumpPicks } from '../dump-pick'
import { fakeAudioContext } from '../emulator-testing'
import { createReplayChoice, type ReplaySummary } from '../replay-choice'
import { REPLAY_994052, REPLAY_994086 } from '../session-testing'
import { streamOfLoaded } from '../stream'
import { AudioOpener } from './audio-opener'
import { TickClock } from './clock'
import { createPlays, type NamedRun } from './plays'
import { CONTROL } from './protocol'
import { type Built, startRun } from './run'
import { Runs } from './runs'
import type { WasmView } from './view'

vi.mock('./run', () => ({ startRun: vi.fn(), watchRun: vi.fn() }))

const fakeRun = () => ({
  clock: new TickClock('1x', 0),
  control: new Int32Array(Object.keys(CONTROL).length),
  speakers: { muted: false, mute: vi.fn(), unmute: vi.fn() },
  silence: undefined,
  failure: undefined as string | undefined,
})

beforeEach(() => {
  vi.mocked(startRun)
    .mockReset()
    .mockImplementation(() => fakeRun() as unknown as NamedRun)
})

/** The streams the runs got, in order. */
const streams = () => vi.mocked(startRun).mock.calls.map(([, picked]) => picked.stream)

const stream994052 = (near: 'p1' | 'p2') =>
  streamOfLoaded(readReplay(replay994052), near).stream.bytes

/** The viewer's presses with a dump ready, 994052 picked and shown. */
async function viewer() {
  let arrive = (): void => undefined
  const answer = new Promise((resolve) => {
    arrive = () => {
      resolve(replay994176)
    }
  })
  const choice = createReplayChoice(() => answer)
  const shown: ReplaySummary[] = []
  const view = {
    shownReplay: () => shown.at(-1),
    showReplay: (summary: ReplaySummary) => shown.push(summary),
    speed: () => '1x',
    showRun: () => undefined,
    failure: () => undefined,
  } as unknown as WasmView
  const context = fakeAudioContext('tap', 'running')
  const audio = new AudioOpener(() => Promise.resolve(context as unknown as AudioContext))
  const runs = new Runs<NamedRun>(() => undefined)
  const dumps = dumpPicks(() => Promise.resolve({} as Built))
  await dumps.pick(new Blob())
  const plays = createPlays({ view, runs, audio, choice, dumps })
  const show = async (pick: Promise<ReplaySummary | undefined>) => {
    const summary = await pick
    if (summary !== undefined) view.showReplay(summary)
  }
  await show(choice.pickTestReplay(REPLAY_994052))
  /** A Load of 994176 that is on its way until `arrive`. */
  const load = () => {
    const pick = choice.loadReplay('smogtours-gen3ou-994176')
    return async () => {
      arrive()
      await show(pick)
    }
  }
  const run = () => runs.current as unknown as ReturnType<typeof fakeRun>
  return { plays, view, context, choice, show, load, run }
}

const end = (run: ReturnType<typeof fakeRun>) => Atomics.store(run.control, CONTROL.finished, 1)
const fail = (run: ReturnType<typeof fakeRun>) => (run.failure = 'the game stopped')

describe('watching from the other side on the viewer', () => {
  it('starts a run that plays over again from the other side', async () => {
    const { plays, view } = await viewer()
    await plays.play()
    expect(plays.flipStarts()).toBe(true)
    await plays.flip()
    expect(view.shownReplay()?.near).toBe('p2')
    expect(streams()).toEqual([stream994052('p1'), stream994052('p2')])
  })

  it.each([
    ['its END', end],
    ['a failure', fail],
  ])('starts nothing after %s, and Restart then plays the new side', async (_, over) => {
    const { plays, run } = await viewer()
    await plays.play()
    over(run())
    expect(plays.flipStarts()).toBe(false)
    expect(await plays.flip()).toContain('Press Start to play it.')
    expect(streams()).toHaveLength(1)
    await plays.restart()
    expect(streams()[1]).toEqual(stream994052('p2'))
  })

  it("leaves Restart on the run's replay while the shown one is another", async () => {
    const { plays, view, choice, show } = await viewer()
    await plays.play()
    await show(choice.pickTestReplay(REPLAY_994086))
    await plays.flip()
    expect(view.shownReplay()?.near).toBe('p2')
    await plays.restart()
    expect(streams()).toEqual([stream994052('p1'), stream994052('p1')])
  })

  it('leaves a paused run and its sound alone while a pick is on its way', async () => {
    const { plays, view, context, load, run } = await viewer()
    await plays.play()
    run().clock.pause(0)
    const arrive = load()
    context.asked.length = 0
    const flipping = plays.flip()
    expect(context.asked).toEqual([])
    expect(run().speakers.mute).not.toHaveBeenCalled()
    await arrive()
    expect(await flipping).toBeUndefined()
    expect(view.shownReplay()).toMatchObject({ id: 'smogtours-gen3ou-994176', near: 'p1' })
    expect(streams()).toHaveLength(1)
  })

  it('keeps the stream of Restart for a press while a pick is on its way', async () => {
    const { plays, load, run } = await viewer()
    await plays.play()
    end(run())
    const arrive = load()
    const flipping = plays.flip()
    await arrive()
    expect(await flipping).toBeUndefined()
    await plays.restart()
    expect(streams()).toEqual([stream994052('p1'), stream994052('p1')])
  })
})

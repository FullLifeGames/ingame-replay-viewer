// The viewer as the specs of its turns drive it (#217): the presses with a fake run in place of the
// worker, 994052 picked and shown, and a module that may still be on its way.
import { vi } from 'vitest'

import replay994052 from '../../../test/fixtures/replays/smogtours-gen3ou-994052.json'
import { streamFromTurn, turnsOf } from '../../gen3/jump'
import { readReplay } from '../../script/replay'
import { dumpPicks } from '../dump-pick'
import { fakeAudioContext } from '../emulator-testing'
import { createReplayChoice, type ReplaySummary } from '../replay-choice'
import { REPLAY_994052 } from '../session-testing'
import { streamOfLoaded } from '../stream'
import { AudioOpener } from './audio-opener'
import { TickClock } from './clock'
import { createPlays, type NamedRun } from './plays'
import { CONTROL } from './protocol'
import { type Built, type Picked, startRun } from './run'
import { Runs } from './runs'
import type { WasmView } from './view'

const fakeRun = (picked: Picked) => ({
  clock: new TickClock('1x', 0),
  control: new Int32Array(Object.keys(CONTROL).length),
  speakers: { muted: false, mute: vi.fn(), unmute: vi.fn() },
  silence: undefined,
  opening: picked.opening ?? 0,
  openedMs: undefined,
  failure: undefined,
})

/** Lets the mocked startRun make fake runs; each spec mocks './run' and calls this first. */
export function fakeRuns(): void {
  vi.mocked(startRun)
    .mockReset()
    .mockImplementation((_, picked) => fakeRun(picked) as unknown as NamedRun)
}

const streamOf = (near: 'p1' | 'p2') => streamOfLoaded(readReplay(replay994052), near).stream.bytes
export const from = (turn: number, near: 'p1' | 'p2' = 'p1') => streamFromTurn(streamOf(near), turn)
export const LAST = turnsOf(streamOf('p1'))
export const LABEL = 'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)'
export const PAST = `${LABEL} ends in turn ${String(LAST)}, so it has no turn ${String(LAST + 1)}.`

/** What each run got to play. */
export const played = () =>
  vi.mocked(startRun).mock.calls.map(([, { stream, opening }]) => ({
    bytes: stream,
    opening: opening ?? 0,
  }))
export const whole = (near: 'p1' | 'p2' = 'p1') => ({ bytes: streamOf(near), opening: 0 })

/** The viewer's presses with 994052 picked and shown, and a dump ready unless `dump` is false. */
export async function viewer(dump: boolean | 'building' = true) {
  let arrive = (): void => undefined
  const answer = new Promise((resolve) => {
    arrive = () => {
      resolve(replay994052)
    }
  })
  const choice = createReplayChoice(() => answer)
  const shown: ReplaySummary[] = []
  const view = {
    shownReplay: () => shown.at(-1),
    showReplay: (summary: ReplaySummary) => shown.push(summary),
    speed: () => '2x',
    showRun: () => undefined,
    failure: () => undefined,
  } as unknown as WasmView
  const context = fakeAudioContext('tap', 'running')
  const suspend = () => {
    context.asked.push('suspend')
    return Promise.resolve()
  }
  Object.assign(context, { suspend })
  const audio = new AudioOpener(() => Promise.resolve(context as unknown as AudioContext))
  const runs = new Runs<NamedRun>(() => undefined)
  /** With 'building', the module is on its way until `build`. */
  let build = (): void => undefined
  const building = new Promise<Built>((resolve) => {
    build = () => {
      resolve({} as Built)
    }
  })
  if (dump !== 'building') build()
  const dumps = dumpPicks(() => building)
  const picking = dump === false ? undefined : dumps.pick(new Blob())
  if (dump === true) await picking
  const plays = createPlays({ view, runs, audio, choice, dumps })
  const show = async (pick: Promise<ReplaySummary | undefined>) => {
    const summary = await pick
    if (summary !== undefined) view.showReplay(summary)
  }
  await show(choice.pickTestReplay(REPLAY_994052))
  /** A Load of 994052 by a link with `query`, on its way until the returned call. */
  const load = (query = '') => {
    const pick = choice.loadReplay(`smogtours-gen3ou-994052${query}`)
    return async () => {
      arrive()
      await show(pick)
    }
  }
  const run = () => runs.current as unknown as ReturnType<typeof fakeRun>
  /** The game reached `turn`: its opening is over. */
  const reach = (turn: number) => {
    Atomics.store(run().control, CONTROL.turn, turn)
    Atomics.store(run().control, CONTROL.done, 10_000)
  }
  const end = () => {
    Atomics.store(run().control, CONTROL.finished, 1)
  }
  return { plays, view, context, choice, show, load, run, reach, end, runs, build }
}

export const line = (shown: unknown) =>
  typeof shown === 'string' ? shown : (shown as { line: string } | undefined)?.line

// The presses that go to a turn (#217): Start and Go with a number, Previous and Next turn, a
// link's turn and a flip that keeps its turn, with a fake run in place of the worker.
import { beforeEach, describe, expect, it, vi } from 'vitest'

import replay994052 from '../../../test/fixtures/replays/smogtours-gen3ou-994052.json'
import { streamFromTurn, turnsOf } from '../../gen3/jump'
import { readReplay } from '../../script/replay'
import { dumpPicks } from '../dump-pick'
import { fakeAudioContext } from '../emulator-testing'
import { createReplayChoice, PICK_DUMP, type ReplaySummary } from '../replay-choice'
import { REPLAY_994052, REPLAY_994086 } from '../session-testing'
import { streamOfLoaded } from '../stream'
import { AudioOpener } from './audio-opener'
import { TickClock } from './clock'
import { createPlays, type NamedRun } from './plays'
import { CONTROL } from './protocol'
import { type Built, type Picked, startRun } from './run'
import { Runs } from './runs'
import type { WasmView } from './view'

vi.mock('./run', () => ({ startRun: vi.fn(), watchRun: vi.fn() }))

const fakeRun = (picked: Picked) => ({
  clock: new TickClock('1x', 0),
  control: new Int32Array(Object.keys(CONTROL).length),
  speakers: { muted: false, mute: vi.fn(), unmute: vi.fn() },
  silence: undefined,
  opening: picked.opening ?? 0,
  openedMs: undefined,
  failure: undefined,
})

beforeEach(() => {
  vi.mocked(startRun)
    .mockReset()
    .mockImplementation((_, picked) => fakeRun(picked) as unknown as NamedRun)
})

const streamOf = (near: 'p1' | 'p2') => streamOfLoaded(readReplay(replay994052), near).stream.bytes
const from = (turn: number, near: 'p1' | 'p2' = 'p1') => streamFromTurn(streamOf(near), turn)
const LAST = turnsOf(streamOf('p1'))
const LABEL = 'Gen 3 OU: A Welcome Guest vs xXEricXx (994052)'
const PAST = `${LABEL} ends in turn ${String(LAST)}, so it has no turn ${String(LAST + 1)}.`

/** What each run got to play. */
const played = () =>
  vi.mocked(startRun).mock.calls.map(([, { stream, opening }]) => ({
    bytes: stream,
    opening: opening ?? 0,
  }))
const whole = (near: 'p1' | 'p2' = 'p1') => ({ bytes: streamOf(near), opening: 0 })

/** The viewer's presses with 994052 picked and shown, and a dump ready unless `dump` is false. */
async function viewer(dump = true) {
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
  const dumps = dumpPicks(() => Promise.resolve({} as Built))
  if (dump) await dumps.pick(new Blob())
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
  return { plays, view, context, choice, show, load, run, reach, end, runs }
}

const line = (shown: unknown) =>
  typeof shown === 'string' ? shown : (shown as { line: string } | undefined)?.line

describe('Start and Go with a turn', () => {
  it('plays from the turn and says so', async () => {
    const { plays } = await viewer()
    const began = vi.fn()
    expect(line(await plays.jump(21, began))).toBe(`Running ${LABEL} from turn 21.`)
    expect(line(await plays.start(12, began))).toBe(`Running ${LABEL} from turn 12.`)
    expect(played()).toEqual([from(21), from(12)])
    expect(began).toHaveBeenCalledTimes(2)
  })

  it('plays from the beginning for 0 and for no number', async () => {
    const { plays } = await viewer()
    expect(line(await plays.jump(0))).toBe(`Running ${LABEL}.`)
    await plays.start(undefined)
    expect(played()).toEqual([whole(), whole()])
  })

  it('leaves the game playing for a turn past the end', async () => {
    const { plays, run } = await viewer()
    await plays.play()
    const before = run()
    const began = vi.fn()
    expect(await plays.jump(LAST + 1, began)).toBe(PAST)
    expect(await plays.start(LAST + 1, began)).toBe(PAST)
    expect(run()).toBe(before)
    expect(began).not.toHaveBeenCalled()
  })

  it('asks for the dump first', async () => {
    const { plays } = await viewer(false)
    await expect(plays.jump(21)).rejects.toThrow(PICK_DUMP)
    await expect(plays.start(21)).rejects.toThrow(PICK_DUMP)
  })

  it('waits for a pick on its way, and a newer press wins', async () => {
    const { plays, load } = await viewer()
    const arrive = load('?p2')
    const older = plays.jump(21)
    const newer = plays.jump(12)
    await arrive()
    expect(await older).toBeUndefined()
    expect(line(await newer)).toBe(`Running ${LABEL} from turn 12.`)
    expect(played()).toEqual([from(12, 'p2')])
  })

  it('plays the shown replay after another pick, as Start does', async () => {
    const { plays, choice, show } = await viewer()
    await plays.play()
    await show(choice.pickTestReplay(REPLAY_994086))
    expect(line(await plays.jump(2))).toContain('(994086) from turn 2.')
  })
})

describe("a link's turn", () => {
  it('is what Start plays while the link is on its way', async () => {
    const { plays, load } = await viewer()
    const arrive = load('?turn=21')
    const starting = plays.start(undefined)
    await arrive()
    expect(line(await starting)).toBe(`Running ${LABEL} from turn 21.`)
    expect(played()).toEqual([from(21)])
  })

  it('past the end starts from the beginning', async () => {
    const { plays, load } = await viewer()
    const arrive = load('?turn=999')
    const starting = plays.start(undefined)
    await arrive()
    await starting
    expect(played()).toEqual([whole()])
  })

  it('leaves Restart at the beginning', async () => {
    const { plays, load } = await viewer()
    await load('?turn=21')()
    await plays.start(21)
    expect(line(await plays.restart())).toBe(`Running ${LABEL}.`)
    expect(played()).toEqual([from(21), whole()])
  })
})

describe('Previous turn and Next turn', () => {
  it('goes one turn on and back from the turn the game is in', async () => {
    const { plays, reach } = await viewer()
    await plays.jump(21)
    reach(21)
    await plays.step(1)
    reach(22)
    await plays.step(-1)
    expect(played()).toEqual([from(21), from(22), from(21)])
  })

  it('counts from the turn the run still goes to, and from a press that waits', async () => {
    const { plays } = await viewer()
    await plays.jump(21)
    await plays.step(1)
    await Promise.all([plays.step(1), plays.step(1)])
    expect(played()).toEqual([from(21), from(22), from(24)])
  })

  it('goes from turn 1 to the beginning, with the intro', async () => {
    const { plays, reach } = await viewer()
    await plays.jump(1)
    reach(1)
    await plays.step(-1)
    expect(played()[1]).toEqual(whole())
  })

  it('says past the last turn that there is none, and goes back after the end', async () => {
    const { plays, reach, end } = await viewer()
    await plays.play()
    reach(LAST)
    expect(await plays.step(1)).toBe(PAST)
    end()
    await plays.step(-1)
    expect(played()).toEqual([whole(), from(LAST - 1)])
  })

  it('does nothing without a run, for another replay or while a pick is on its way', async () => {
    const { plays, choice, show, load } = await viewer()
    expect(await plays.step(1)).toBeUndefined()
    await plays.play()
    const arrive = load()
    expect(await plays.step(1)).toBeUndefined()
    await arrive()
    await show(choice.pickTestReplay(REPLAY_994086))
    expect(await plays.step(1)).toBeUndefined()
    expect(played()).toHaveLength(1)
  })
})

describe('a jump in a pause', () => {
  it('leaves the new turn paused, at the speed of the page', async () => {
    const { plays, run, reach, context } = await viewer()
    await plays.play()
    reach(12)
    run().clock.pause(500)
    context.asked.length = 0
    await plays.step(1)
    expect(run().clock.paused).toBe(true)
    expect(Atomics.load(run().control, CONTROL.allowed)).toBe(0)
    expect(context.asked.at(-1)).toBe('suspend')
    await plays.jump(21)
    expect(run().clock.paused).toBe(true)
    expect(vi.mocked(startRun).mock.calls.at(-1)?.[2]).toBe('2x')
  })

  it('plays on Start and on Restart', async () => {
    const { plays, run } = await viewer()
    await plays.play()
    run().clock.pause(500)
    await plays.start(21)
    expect(run().clock.paused).toBe(false)
    run().clock.pause(500)
    await plays.restart()
    expect(run().clock.paused).toBe(false)
  })
})

describe('a flip and the turn', () => {
  it('asks the other side for the turn the game is in', async () => {
    const { plays, reach } = await viewer()
    await plays.play()
    reach(12)
    await plays.flip()
    expect(played()[1]).toEqual(from(12, 'p2'))
  })

  it('goes to the turn that an opening goes to', async () => {
    const { plays } = await viewer()
    await plays.jump(21)
    await plays.flip()
    expect(played()[1]).toEqual(from(21, 'p2'))
  })

  it('stays paused at its turn', async () => {
    const { plays, run, reach } = await viewer()
    await plays.play()
    reach(12)
    run().clock.pause(500)
    await plays.flip()
    expect(run().clock.paused).toBe(true)
    expect(played()[1]).toEqual(from(12, 'p2'))
  })

  it('before turn 1 starts over and plays, a pause too', async () => {
    const { plays, run } = await viewer()
    await plays.play()
    run().clock.pause(500)
    await plays.flip()
    expect(run().clock.paused).toBe(false)
    expect(played()[1]).toEqual(whole('p2'))
  })

  it('takes the turn of a press that waits', async () => {
    const { plays } = await viewer()
    const going = plays.jump(21)
    const flipping = plays.flip()
    await Promise.all([going, flipping])
    expect(played()).toEqual([from(21, 'p2')])
  })
})

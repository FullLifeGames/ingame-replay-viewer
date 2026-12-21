// The emulator page's Start and Restart (#8, #51, #69), over a session that runs the real adapter
// on a fake mGBA core. Firefox may refuse an audio resume that runs after the click handler first
// yields, so each press calls the sound before it returns.
import { describe, expect, it } from 'vitest'

import replay994052 from '../../test/fixtures/replays/smogtours-gen3ou-994052.json'
import replay994176 from '../../test/fixtures/replays/smogtours-gen3ou-994176.json'
import { readReplay } from '../script/replay'
import { audioHandOver, createEmulator, NOT_STARTED_LINE } from './emulator'
import { fakeAudioContext, fakeCore } from './emulator-testing'
import { emulatorPresses, type PressView } from './emulator-presses'
import { type ReplaySummary, SessionError } from './replay-choice'
import {
  ready,
  REPLAY_994052,
  REPLAY_994086,
  SHOWDOWN_994176,
  slotStream,
  STREAM_994052,
  world,
} from './session-testing'
import type { StatusLine } from './status'
import { streamOfLoaded } from './stream'

/** A page whose status line and failures land in `shown`. */
function fakeView() {
  const shown: (string | StatusLine | Error)[] = []
  const summaries: ReplaySummary[] = []
  const view: PressView = {
    shownReplay: () => summaries.at(-1),
    showReplay: (summary) => summaries.push(summary),
    start: { disabled: false },
    restart: { disabled: true },
    status: (line) => shown.push(line),
    failure: (error) => shown.push(error as Error),
  }
  return { view, shown }
}

/** The page after its dump, 994052 and a Start that ran: the adapter holds the tap's context. */
async function started() {
  const context = fakeAudioContext('tap', 'suspended')
  const core = fakeCore()
  const audio = audioHandOver(() => context)
  const { session } = world(createEmulator(core, audio))
  await ready(session)
  const page = fakeView()
  const presses = emulatorPresses(session, page.view, audio)
  presses.start()
  const askedInClick = [...context.asked]
  await expect.poll(() => page.view.restart.disabled).toBe(false)
  return { askedInClick, context, core, presses, ...page }
}

describe('the emulator page', () => {
  it('opens the sound inside the Start click and names the replay by its label once it runs', async () => {
    const { askedInClick, view, shown } = await started()
    expect(askedInClick).toEqual(['resume'])
    expect(view.start.disabled).toBe(false)
    expect(shown).toEqual([
      'Starting the emulator.',
      'Started Gen 3 OU: A Welcome Guest vs xXEricXx (994052).',
    ])
  })

  // The pick's counts under "Details" hold the stream's bytes (#90), so no status line repeats
  // them there: the page showed "6692 bytes of instruction stream." over "494 instructions, 6692
  // bytes of instruction stream." after Start.
  it('writes no bytes of the stream under "Details" after Start or Restart', async () => {
    const { presses, shown } = await started()
    presses.restart()
    const details = shown.map((one) =>
      typeof one === 'object' && 'detail' in one ? one.detail : '',
    )
    expect(details.filter((detail) => detail.includes('bytes'))).toEqual([])
    expect(shown.at(-1)).toBe(
      'Restarted Gen 3 OU: A Welcome Guest vs xXEricXx (994052) from the beginning.',
    )
  })

  it('resumes the sound inside the Restart click, before the handler first yields', async () => {
    const { context, core, presses, shown } = await started()
    // A browser suspends a running context, as Chrome does when the tab plays nothing for a while.
    context.state = 'suspended'
    context.asked.length = 0
    presses.restart()
    expect(context.asked).toEqual(['resume'])
    expect(core.calls.at(-1)).toBe('quickReload')
    expect(shown.at(-1)).toBe(
      'Restarted Gen 3 OU: A Welcome Guest vs xXEricXx (994052) from the beginning.',
    )
  })

  it('shows the refusal of a Restart before any Start', () => {
    const { session } = world()
    const page = fakeView()
    emulatorPresses(
      session,
      page.view,
      audioHandOver(() => fakeAudioContext('tap', 'running')),
    ).restart()
    expect(page.shown).toEqual([new SessionError(`Could not restart: ${NOT_STARTED_LINE}`)])
  })
})

// #215: the button that watches from the other side. The emulator page has no panel, so the pick's
// summary and the line are what the press changes, and the game when it holds the shown replay.
describe('watching from the other side on the emulator page', () => {
  async function page() {
    const context = fakeAudioContext('tap', 'suspended')
    const core = fakeCore()
    const audio = audioHandOver(() => context)
    const adapter = createEmulator(core, audio)
    const roms: Uint8Array[] = []
    const made = world({
      ...adapter,
      run: (rom) => {
        roms.push(new Uint8Array(rom))
        adapter.run(rom)
      },
    })
    await ready(made.session)
    const view = fakeView()
    const summary = await made.session.pickTestReplay(REPLAY_994052)
    if (summary !== undefined) view.view.showReplay(summary)
    const presses = emulatorPresses(made.session, view.view, audio)
    return { ...made, ...view, context, core, presses, roms, audio }
  }
  /** A Load of 994176 that Showdown answers once the test calls `arrive`. */
  function loading(made: Awaited<ReturnType<typeof page>>) {
    let answer = (): void => undefined
    made.answers.set(
      SHOWDOWN_994176,
      new Promise((resolve) => {
        answer = () => {
          resolve(replay994176)
        }
      }),
    )
    const picking = made.session.loadReplay('smogtours-gen3ou-994176')
    /** Answers, and shows the pick as the page does. */
    const arrive = async (): Promise<void> => {
      answer()
      const summary = await picking
      if (summary !== undefined) made.view.showReplay(summary)
    }
    return { arrive }
  }
  const otherSide = () => streamOfLoaded(readReplay(replay994176), 'p2').stream.bytes
  const streamFrom = (near: 'p1' | 'p2') =>
    streamOfLoaded(readReplay(replay994052), near).stream.bytes

  it('changes the pick and asks for Start while nothing runs', async () => {
    const { presses, view, shown, roms, session, context } = await page()
    presses.flip()
    await expect.poll(() => view.shownReplay()?.near).toBe('p2')
    expect(shown.at(-1)).toContain("seen from xXEricXx's side. Press Start to play it.")
    expect(context.asked).toEqual([])
    expect(roms).toEqual([])
    await session.start()
    expect(slotStream(roms[0] ?? new Uint8Array())).toEqual(streamFrom('p2'))
  })

  it('starts the running replay again from the other side, with the sound in the click', async () => {
    const { presses, view, shown, roms, context } = await page()
    presses.start()
    await expect.poll(() => view.restart.disabled).toBe(false)
    context.state = 'suspended'
    context.asked.length = 0
    presses.flip()
    expect(context.asked).toEqual(['resume'])
    await expect.poll(() => roms.length).toBe(2)
    await expect.poll(() => view.start.disabled).toBe(false)
    expect(slotStream(roms[0] ?? new Uint8Array())).toEqual(STREAM_994052)
    expect(slotStream(roms[1] ?? new Uint8Array())).toEqual(streamFrom('p2'))
    expect(shown.at(-1)).toBe('Started Gen 3 OU: A Welcome Guest vs xXEricXx (994052).')
    presses.flip()
    await expect.poll(() => roms.length).toBe(3)
    expect(slotStream(roms[2] ?? new Uint8Array())).toEqual(STREAM_994052)
  })

  it('knows the replay a Start played when its pick was still on its way', async () => {
    const made = await page()
    const { presses, view, roms } = made
    const { arrive } = loading(made)
    presses.start()
    await arrive()
    await expect.poll(() => view.restart.disabled).toBe(false)
    presses.flip()
    await expect.poll(() => roms.length).toBe(2)
    expect(slotStream(roms[1] ?? new Uint8Array())).toEqual(otherSide())
  })

  it('knows that replay while the Start still waits', async () => {
    const made = await page()
    const { view, roms, session, audio } = made
    let release = (): void => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const slow = async () => {
      const summary = await session.start()
      await gate
      return summary
    }
    const presses = emulatorPresses({ ...session, start: slow }, view, audio)
    const { arrive } = loading(made)
    presses.start()
    await arrive()
    await expect.poll(() => roms.length).toBe(1)
    presses.flip()
    release()
    await expect.poll(() => roms.length).toBe(2)
    expect(slotStream(roms[1] ?? new Uint8Array())).toEqual(otherSide())
  })

  it('does nothing while a pick is on its way', async () => {
    const made = await page()
    const { presses, view, shown, roms, context } = made
    presses.start()
    await expect.poll(() => view.restart.disabled).toBe(false)
    const { arrive } = loading(made)
    context.asked.length = 0
    const lines = [...shown]
    presses.flip()
    expect(view.start.disabled).toBe(false)
    expect(context.asked).toEqual([])
    await arrive()
    expect(shown).toEqual(lines)
    expect(roms).toHaveLength(1)
    expect(view.shownReplay()?.near).toBe('p1')
  })

  it('leaves the game alone when it plays another replay than the shown one', async () => {
    const { presses, view, roms, session } = await page()
    presses.start()
    await expect.poll(() => view.restart.disabled).toBe(false)
    const other = await session.pickTestReplay(REPLAY_994086)
    if (other !== undefined) view.showReplay(other)
    presses.flip()
    await expect.poll(() => view.shownReplay()?.near).toBe('p2')
    expect(roms).toHaveLength(1)
  })
})

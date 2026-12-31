import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { environmentProblem } from '../environment'
import { environmentLine, visitorLine } from '../visitor'
import type { Sound } from '../wasm/audio-opener'
import type { Run } from '../wasm/run'
import { emeraldRoom } from './emerald-room'
import { CLICK_FOR_SOUND, HELD_MS, HTTP_LINE } from './emerald-room-sound'
import type { Session } from './emerald-session'
import { fakePage } from './room-dom-testing'
import { NO_PORT } from './room-note'
import { PORT_MS, SHOWDOWNS_VIEW } from './room-port'

vi.mock('../kept-file.ts', () => ({
  indexedBox: () => undefined,
  keptFile: () => ({
    read: () => Promise.resolve(undefined),
    write: () => Promise.resolve('kept'),
    forget: () => Promise.resolve(true),
  }),
}))

const LOOK_MS = 500
type Progress = ReturnType<Session['player']['progress']>

/** Emerald's page in the room, or in a tab; `plays` is false where it has no way to run. */
function emerald({ framed = true, plays = true, secure = true } = {}) {
  const page = fakePage(framed, ['link', 'screen'])
  Object.assign(window, { isSecureContext: secure, devicePixelRatio: 1 })
  const now = { run: undefined as Run | undefined, progress: { phase: 'waiting' } as Progress }
  const context = {
    state: 'suspended',
    resume: vi.fn(() => new Promise<void>(() => undefined)),
    suspend: vi.fn(() => Promise.resolve()),
  }
  const session = { run: () => now.run, player: { progress: () => now.progress } }
  const canvas = page.get('screen')
  const room = emeraldRoom({
    canvas: canvas as unknown as HTMLCanvasElement,
    audio: { openNow: () => Promise.resolve(context as unknown as Sound) },
    session: () => (plays ? (session as unknown as Session) : undefined),
  })
  const starts = () => {
    now.run = { silence: undefined } as Run
    now.progress = { phase: 'playing' }
  }
  const note = () => {
    const { hidden, dataset, line } = page.get('room-note')
    return hidden ? undefined : [dataset.kind, line.textContent]
  }
  return { page, now, context, canvas, room, starts, note }
}

function inFrame(options: { plays?: boolean; secure?: boolean } = {}) {
  const { room, ...rest } = emerald(options)
  if (room === undefined) throw new Error('the page is not in the room')
  return { ...rest, room }
}

const looks = (count = 1) => vi.advanceTimersByTimeAsync(count * LOOK_MS)

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Emerald in a tab of its own', () => {
  it('keeps its page as it is', () => {
    const { page, room, canvas } = emerald({ framed: false })
    expect(room).toBeUndefined()
    expect(page.inserted).toEqual([])
    expect(page.body.children).toEqual([])
    expect(canvas.style).toEqual({})
  })
})

describe('Emerald in the larger frame of the battle room (#268)', () => {
  // A frame between two and three times: today's takes two, the larger one the largest picture.
  it('fits by the larger frame’s rule once the add-on says "grown"', async () => {
    const { page, canvas } = inFrame()
    Object.assign(document.documentElement, { clientWidth: 610, clientHeight: 444 })
    const { say } = page.connect()
    await looks()
    expect(canvas.style.width).toBe('480px')
    say('grown')
    await looks()
    expect(canvas.style.width).toBe('600px')
    say('grows')
    await looks()
    expect(canvas.style.width).toBe('480px')
  })
})

describe('Emerald in the battle room (#248)', () => {
  it('stands under the bar with its picture and its list alone', () => {
    const { page } = inFrame()
    expect(page.body.children.map(({ id }) => id)).toEqual(['stage'])
    expect(page.get('stage').children.map(({ id }) => id)).toEqual(['beside'])
    expect(page.get('room-lines').children.map(({ id }) => id)).toEqual(['link'])
  })

  it('draws the picture at twice its size in the frame over the scene', async () => {
    const { page, canvas } = inFrame()
    // The whole page: the picture stands under its bar of 44 px.
    Object.assign(page.root, { clientWidth: 640, clientHeight: 364 })
    await looks()
    expect([page.root.classes.has('bar-beside'), page.get('stage').style.width]).toEqual([
      false,
      '',
    ])
    expect(canvas.style).toMatchObject({
      left: '80px',
      top: '0px',
      width: '480px',
      height: '320px',
    })
    // Out of sight without a size, the picture keeps its place.
    Object.assign(page.root, { clientWidth: 0, clientHeight: 0 })
    await looks()
    expect(canvas.style.width).toBe('480px')
  })

  it('puts the bar beside the picture where only that keeps it twice its size', async () => {
    const { page, canvas } = inFrame()
    Object.assign(page.root, { clientWidth: 636, clientHeight: 363 })
    await looks()
    expect([page.root.classes.has('bar-beside'), page.get('stage').style.width]).toEqual([
      true,
      '480px',
    ])
    expect(canvas.style).toMatchObject({ left: '0px', top: '21px', height: '320px' })
  })

  // Scene: a window of 640 px, where the new client leaves a frame 360 px wide (#270).
  it('shows the picture at the full width of a narrow frame, under a bar of two rows', async () => {
    const { page, canvas } = inFrame()
    Object.assign(page.root, { clientWidth: 356, clientHeight: 355 })
    await looks()
    expect([[...page.root.classes], page.properties.get('--room-bar')]).toEqual([
      ['in-room', 'bar-narrow'],
      '84px',
    ])
    expect(canvas.style.width).toBe('356px')
    Object.assign(page.root, { clientWidth: 640, clientHeight: 364 })
    await looks()
    expect([[...page.root.classes], page.properties.get('--room-bar')]).toEqual([
      ['in-room'],
      '44px',
    ])
  })

  // An empty canvas is a black box on the stage, across the prompt's sentence.
  it('shows no picture before the game started', async () => {
    const { canvas, starts } = inFrame()
    await looks()
    expect(canvas.style.opacity).toBe('0')
    starts()
    await looks()
    expect(canvas.style.opacity).toBe('')
  })

  // Scene: the player reloaded Showdown's tab in turn 8 (#260).
  it('names the turn it goes to in the game’s place until the game stands there', async () => {
    const { canvas, now, starts, note } = inFrame()
    starts()
    now.progress = { phase: 'playing', going: 8 }
    await looks()
    expect(note()).toEqual(['going', 'Going to turn 8'])
    expect(canvas.style.opacity).toBe('0')
    now.progress = { phase: 'playing' }
    await looks()
    expect(note()?.[0]).not.toBe('going')
    expect(canvas.style.opacity).toBe('')
  })

  // Scene: your foe forfeits while the game is on its way to turn 8 (#260).
  it('offers to close a game that catches up with a battle that is over', async () => {
    const { page, now, starts } = inFrame()
    const { say } = page.connect()
    starts()
    now.progress = { phase: 'playing', going: 8 }
    say('ended')
    await looks()
    expect(page.get('room-back').textContent).toBe('Close the game')
  })

  // Scene: a browser that cannot suspend the module. The add-on waits ten seconds for the port.
  it('takes the port without a way to play, says why and offers to close', async () => {
    const { page, room, note } = inFrame({ plays: false })
    const problem = environmentProblem({
      isSecureContext: true,
      crossOriginIsolated: false,
      way: 'no-suspension',
    })
    if (problem === undefined) throw new Error('the page could play')
    room.failed(environmentLine(problem, { host: 'play.example', pathname: '/' }).line)
    const { heard } = page.connect()
    expect(heard).toEqual([{ content: [] }, { room: 'larger' }, { room: 'waiting' }])
    await looks()
    expect(heard.at(-1)).toEqual({ room: 'show' })
    expect(note()).toEqual(['failed', problem.detail])
    expect(page.get('room-back').textContent).toBe('Close the game')
    page.get('room-back').click()
    expect(heard.at(-1)).toEqual({ room: 'close' })
  })

  it('says why it refuses a battle, in the room’s words', async () => {
    const { page, now, note } = inFrame()
    page.connect()
    now.progress = { phase: 'stopped', stopped: 'Finish it in your Showdown tab.' }
    await looks()
    expect(note()).toEqual(['stopped', "Finish it in Showdown's view."])
    expect(page.get('room-back').textContent).toBe('Close the game')
  })

  it('offers the way back while it plays, and to close after the last turn', async () => {
    const { page, now, starts } = inFrame()
    page.connect()
    starts()
    await looks()
    expect(page.get('room-back').textContent).toBe(SHOWDOWNS_VIEW)
    now.progress = { phase: 'ended' }
    await looks()
    expect(page.get('room-back').textContent).toBe('Close the game')
  })

  it('says a failure in the room’s words', async () => {
    const { room, note } = inFrame()
    room.failed(visitorLine(new Error('odd')).line)
    await looks()
    expect(note()).toEqual([
      'failed',
      "The page hit a problem it has no line for. Go on in Showdown's view.",
    ])
  })

  it('says that no port came', async () => {
    const { note } = inFrame()
    await vi.advanceTimersByTimeAsync(PORT_MS + LOOK_MS)
    expect(note()).toEqual(['failed', NO_PORT])
  })

  it('says that it builds the game from the file to the start', async () => {
    const { page, room, starts, note } = inFrame()
    page.connect()
    await looks()
    expect(note()).toBeUndefined()
    room.picked(new File([], 'dump.bin'))
    await looks()
    expect(note()).toEqual(['busy', 'Building Emerald from your file. This takes a few seconds.'])
    room.built()
    starts()
    await looks()
    expect(note()).toBeUndefined()
  })
})

describe('the sound of the frame', () => {
  it('waits for a key under a note, and the key is the game’s', async () => {
    const { page, room, starts, note, context, canvas } = inFrame()
    page.connect()
    await vi.advanceTimersByTimeAsync(HELD_MS)
    starts()
    await looks(2)
    expect(note()).toEqual(['sound', CLICK_FOR_SOUND])
    context.resume.mockClear()
    page.key()
    expect(context.resume).toHaveBeenCalledOnce()
    expect(room.takesKey(page.body as unknown as EventTarget)).toBe(true)
    expect(page.focused()).toBe(canvas.id)
    await looks(4)
    expect(note()).toBeUndefined()
  })

  it('is off over plain http, with the reason on its button', async () => {
    const { page, room, starts, note } = inFrame({ secure: false })
    page.connect()
    await expect(room.sound()).resolves.toHaveProperty('reason')
    starts()
    await looks()
    expect(note()).toEqual(['sound', HTTP_LINE])
    expect([page.get('room-sound').disabled, page.get('room-sound').title]).toEqual([
      true,
      HTTP_LINE,
    ])
  })
})

describe('the keys of the frame', () => {
  it('are the game’s on the picture and on the page, not on a button or a link', () => {
    const { page, room, canvas } = inFrame()
    const takes = (target: unknown) => room.takesKey(target as EventTarget | null)
    expect([takes(canvas), takes(page.body)]).toEqual([true, true])
    expect([takes(page.get('room-sound')), takes(page.get('link')), takes(null)]).toEqual([
      false,
      false,
      false,
    ])
  })

  it('stay with an open panel, wherever the focus went', () => {
    const { page, room, canvas } = inFrame()
    page.get('room-name').click()
    expect(room.takesKey(canvas as unknown as EventTarget)).toBe(false)
    page.get('room-name').click()
    expect(room.takesKey(canvas as unknown as EventTarget)).toBe(true)
  })

  it('go to the picture at the start, but not away from a button nor out of Showdown’s chat', async () => {
    const { page, starts, canvas } = inFrame()
    expect(canvas.tabIndex).toBe(0)
    starts()
    await looks()
    expect(page.focused()).toBe('screen')

    // Scene: the player pressed the prompt's button, which went with the prompt.
    const prompt = inFrame()
    prompt.page.get('room-file').focus()
    prompt.starts()
    await looks()
    expect(prompt.page.focused()).toBe('screen')

    const button = inFrame()
    button.page.get('room-sound').focus()
    button.starts()
    await looks()
    expect(button.page.focused()).toBe('room-sound')

    const chat = inFrame()
    Object.assign(document, { hasFocus: () => false })
    chat.starts()
    await looks()
    expect(chat.page.focused()).toBe('')
  })
})

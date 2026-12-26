// The wiring of Emerald's page (main.ts), with its parts as fakes: what the page does in a tab of
// its own and in Showdown's battle room (#248). The parts have specs of their own, and the e2e runs
// the page whole.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Sound } from '../wasm/audio-opener'
import type { Built } from '../wasm/run'
import type { wireDump } from './emerald-dump'
import type { EmeraldRoom } from './emerald-room'
import type { SessionDeps } from './emerald-session'
import { EMERALD } from './emerald-words'

interface Parts {
  way: string
  room: unknown
  dump: unknown
  session: unknown
  /** What the run's channel got for its sound. */
  sound: (() => unknown) | undefined
  /** What the page handed the join for the battle. */
  live: { undone?: (request: number | undefined) => void } | undefined
  /** What the page did, in order. */
  readonly asked: string[]
}

const parts = vi.hoisted<Parts>(() => ({
  way: 'page',
  room: undefined,
  dump: undefined,
  session: undefined,
  sound: undefined,
  live: undefined,
  asked: [],
}))

const SOUND = { reason: 'silent for the spec', words: '' } satisfies Sound
const view = {
  status: (line: string) => parts.asked.push(`status ${line}`),
  failure: () => parts.asked.push('failure'),
  showOnly: ({ line }: { line: string }) => parts.asked.push(`only ${line}`),
  say: () => undefined,
  join: Object.assign(new EventTarget(), { disabled: true }),
}
vi.mock('./emerald-view', () => ({ findEmeraldView: () => view }))
vi.mock('./emerald-room', () => ({ emeraldRoom: () => parts.room }))
vi.mock('./emerald-loop', () => ({
  drawLoop: ({ keepsOn }: { keepsOn: boolean }) => parts.asked.push(`keeps on ${String(keepsOn)}`),
}))
vi.mock('./emerald-keys', () => ({ wireKeys: () => () => undefined }))
vi.mock('./emerald-dump', () => ({
  wireDump: (deps: unknown) => {
    parts.dump = deps
  },
}))
vi.mock('./emerald-session', () => ({
  newSession: (deps: unknown) => {
    parts.session = deps
    return {
      active: () => false,
      attach: () => parts.asked.push('attach'),
      run: () => undefined,
      player: {
        undone: (request: number | undefined) => parts.asked.push(`undone ${String(request)}`),
      },
    }
  },
}))
vi.mock('./run-channel', () => ({
  runChannel: ({ sound }: { sound: () => unknown }) => {
    parts.sound = sound
  },
}))
vi.mock('./join', () => ({
  joinGame: ({ live }: { live: Parts['live'] }) => {
    parts.live = live
    return { join: () => parts.asked.push('join'), chose: () => undefined }
  },
}))
vi.mock('../practice/addon-link', () => ({ whenAddon: () => Promise.resolve({ addon: {} }) }))
vi.mock('../wasm/module-way', () => ({ wayHere: () => parts.way, memoryOf: () => 'plain' }))
vi.mock('../wasm/run', () => ({ buildModule: vi.fn(), openAudioContext: vi.fn() }))

const settled = () => new Promise((resolve) => setTimeout(resolve, 0))
const dump = () => parts.dump as Parameters<typeof wireDump>[0]

/** The page's start: in a frame with `room`, or in a tab without one. */
async function opens(room?: Partial<EmeraldRoom>, way = 'page') {
  parts.way = way
  parts.room = room
  const own: Record<string, unknown> = { location: { search: '' } }
  own.parent = room === undefined ? own : {}
  vi.stubGlobal('window', own)
  vi.stubGlobal('location', { host: 'play.example', pathname: '/live/emerald/' })
  vi.stubGlobal('isSecureContext', true)
  vi.stubGlobal('crossOriginIsolated', way === 'worker')
  await import('./main')
  await settled()
}

/** A room whose port, file and sound come when the spec says. */
function fakeRoom() {
  let come: () => void = () => undefined
  let plays: (sound: Sound) => void = () => undefined
  const coming = new Promise<Sound>((resolve) => (plays = resolve))
  const room = {
    ready: new Promise<void>((resolve) => (come = resolve)),
    sound: vi.fn(() => coming),
    built: vi.fn(),
    failed: vi.fn(),
    picked: vi.fn(),
    takeKept: vi.fn(),
    takesKey: () => true,
  }
  const ready = () => {
    come()
  }
  const sounds = () => {
    plays(SOUND)
  }
  return { room, ready, sounds }
}

beforeEach(() => {
  vi.resetModules()
  parts.asked.length = 0
  parts.dump = undefined
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Emerald’s page in a tab of its own', () => {
  it('asks for the dump and a press, and stands still out of sight', async () => {
    class Probe {
      constructor(_url: string, options: WorkerOptions) {
        parts.asked.push(options.type ?? '')
      }
      terminate = () => undefined
    }
    vi.stubGlobal('Worker', Probe)
    await opens(undefined, 'worker')
    expect(parts.asked).toEqual(['module', 'keeps on false', `status ${EMERALD.ready}`])
    dump().built({} as Built)
    expect(parts.asked.slice(3)).toEqual([`status ${EMERALD.built}`, 'attach'])
  })

  it('shows alone why it cannot play', async () => {
    await opens()
    expect(parts.asked).toHaveLength(1)
    expect(parts.asked[0]).toMatch(/^only /)
  })
})

describe('Emerald’s page in the battle room (#248)', () => {
  it('joins by itself once the port and the file are there', async () => {
    const { room, ready } = fakeRoom()
    await opens(room)
    expect(parts.asked).toEqual(['keeps on true'])
    ready()
    await settled()
    expect(parts.asked).toEqual(['keeps on true', 'join'])
  })

  it('starts the built game once the sound had its moment', async () => {
    const { room, sounds } = fakeRoom()
    await opens(room)
    // The wait for the sound counts from the start, so nothing asks for it before.
    expect(room.sound).not.toHaveBeenCalled()
    dump().built({} as Built)
    await settled()
    expect(room.sound).toHaveBeenCalledOnce()
    expect(parts.asked).not.toContain('attach')
    sounds()
    await settled()
    expect(room.built).toHaveBeenCalledOnce()
    expect(parts.asked).toContain('attach')
  })

  it('hands the battle a Cancel on Showdown (#260)', async () => {
    const { room } = fakeRoom()
    await opens(room)
    parts.live?.undone?.(7)
    expect(parts.asked).toContain('undone 7')
  })

  it('gives the run the sound that the room opened', async () => {
    const { room, sounds } = fakeRoom()
    await opens(room)
    dump().built({} as Built)
    sounds()
    await settled()
    ;(parts.session as SessionDeps).open({} as Built, () => undefined)
    expect(parts.sound?.()).toBe(SOUND)
  })

  it('takes no file without a way to play, and hands the room the reason', async () => {
    const { room } = fakeRoom()
    await opens(room, 'no-suspension')
    expect(room.failed).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('Firefox 153') as string,
    )
    expect([parts.asked, parts.dump]).toEqual([[], undefined])
  })

  it('hands the room a failed build and a failed run', async () => {
    const { room } = fakeRoom()
    await opens(room)
    // The page's own copy of the class, which its words go by.
    const { RunFailure } = await import('../wasm/failures')
    dump().room?.failed(new Error('odd'))
    const session = parts.session as SessionDeps
    session.failed(new RunFailure({ kind: 'stopped', line: 'The game stopped: odd' }))
    expect(room.failed.mock.calls.map(([line]) => line as unknown)).toEqual([
      expect.stringContaining('a problem'),
      expect.stringContaining('The game stopped'),
    ])
  })
})

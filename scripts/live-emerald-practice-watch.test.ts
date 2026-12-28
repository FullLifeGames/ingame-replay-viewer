import { describe, expect, it } from 'vitest'

import type { PageLook, PageProgress } from '../e2e/live-emerald-keys.ts'
import { EmeraldWatch, FROZEN_MS } from './live-emerald-practice-watch.ts'
import { STALL_FRAMES } from './wasm-run-watch.ts'

const at = (frame: number, progress: PageProgress, status: object = {}): PageLook => ({
  progress,
  choices: [],
  status: { frame, done: 7, total: 7, finished: false, finishedAt: 0, paused: false, ...status },
  outcome: 'none',
})
const PLAYING: PageProgress = { phase: 'playing' }

describe('the watch over the Emerald page (#194)', () => {
  it('gives each menu once, and the end', () => {
    const watch = new EmeraldWatch()
    const menu = { phase: 'menu', menu: 1, rqid: 3 }
    expect(watch.look(at(10, PLAYING), 0)).toBeUndefined()
    expect(watch.look(at(20, menu), 1)).toEqual({ number: 1, rqid: 3 })
    expect(watch.look(at(30, menu), 2)).toBeUndefined()
    expect(watch.look(at(40, { ...menu, menu: 2 }), 3)).toEqual({ number: 2, rqid: 3 })
    expect(watch.look(at(50, { phase: 'ended' }), 4)).toBe('ended')
  })

  it('fails by name when the page stopped or the game failed', () => {
    const stopped = { phase: 'stopped', stopped: 'Emerald stopped following this battle.' }
    expect(() => new EmeraldWatch().look(at(1, stopped), 0)).toThrow(
      'the page stopped: Emerald stopped following this battle.',
    )
    expect(() => new EmeraldWatch().look(at(1, PLAYING, { failure: 'it trapped' }), 0)).toThrow(
      'the game failed: it trapped',
    )
  })

  it('names a game whose frames stand still', () => {
    const watch = new EmeraldWatch()
    watch.look(at(5, PLAYING), 0)
    expect(watch.look(at(5, PLAYING), FROZEN_MS - 1)).toBeUndefined()
    expect(() => watch.look(at(5, PLAYING), FROZEN_MS)).toThrow('hangs: it stands at frame 5')
  })

  it('names a game that runs and plays nothing, but not one that waits at a menu', () => {
    const watch = new EmeraldWatch()
    const menu = { phase: 'menu', menu: 1, rqid: 3 }
    watch.look(at(1, menu), 0)
    watch.look(at(1 + 2 * STALL_FRAMES, menu), 1)
    expect(() => watch.look(at(1 + 3 * STALL_FRAMES, PLAYING), 2)).not.toThrow()
    expect(() => watch.look(at(1 + 4 * STALL_FRAMES, PLAYING), 3)).toThrow('a stall')
  })

  it('names a game that never starts', () => {
    const watch = new EmeraldWatch()
    const waiting: PageLook = { ...at(0, { phase: 'waiting' }), status: undefined }
    watch.look(waiting, 0)
    expect(() => watch.look(waiting, FROZEN_MS)).toThrow('the game has not started')
  })
})

import { EventEmitter } from 'node:events'

import type { BrowserContext } from '@playwright/test'
import { describe, expect, it } from 'vitest'

import { SilentSounds, watchPageErrors } from './live-silent-sounds.ts'

const SOUND = 'http://127.0.0.1:5192/audio/notification.wav'
const CHROMIUM = 'Failed to load because no supported source was found.'
const CHROMIUM_AGAIN = 'The element has no supported sources.'
const FIREFOX =
  'The media resource indicated by the src attribute or assigned media provider object was not suitable.'

// Scene: the checkout of Showdown's client holds no sounds, so its first one answers 404, and the
// client leaves the failed play as a page error.
describe('the sound that Showdown’s client has no file for (#194, #230, #247)', () => {
  const error = { tab: 'showdown', showdown: true, message: CHROMIUM }
  const missed = (tab: string, url = SOUND) => {
    const sounds = new SilentSounds<string>()
    sounds.answered404(tab, url)
    return sounds
  }

  it('is no fault in the Showdown tab, once for each sound that answered 404', () => {
    const sounds = missed('showdown')
    expect(sounds.excuses(error)).toBe(true)
    expect(sounds.excuses(error)).toBe(false)
    sounds.answered404('showdown', SOUND)
    expect(sounds.excuses(error)).toBe(true)
  })

  // The client keeps the audio element: the music that goes on after a mute asks for no file again.
  it.each([CHROMIUM_AGAIN, FIREFOX])('is no fault when it plays again: %s', (message) => {
    const sounds = missed('showdown')
    expect(sounds.excuses({ ...error, message })).toBe(true)
    expect(sounds.excuses({ ...error, message })).toBe(true)
  })

  it.each([CHROMIUM, CHROMIUM_AGAIN, FIREFOX])('stays a fault with no 404: %s', (message) => {
    expect(new SilentSounds<string>().excuses({ ...error, message })).toBe(false)
    expect(missed('emerald').excuses({ ...error, message })).toBe(false)
    const sprite = 'http://127.0.0.1:5192/sprites/ani/x.gif'
    expect(missed('showdown', sprite).excuses({ ...error, message })).toBe(false)
  })

  it.each([[{ showdown: false }], [{ message: 'x is undefined' }], [{ tab: undefined }]])(
    'stays a fault with %j',
    (change) => {
      expect(missed('showdown').excuses({ ...error, ...change })).toBe(false)
    },
  )
})

// Scene: Showdown's window and the game's page in one browser, and what each throws.
describe('the page errors of a browser with Showdown’s client (#247)', () => {
  const tabAt = (url: string) => ({ url: () => url })
  const showdown = tabAt('http://127.0.0.1:5192/battle-gen5ou-1')

  function watched() {
    const context = new EventEmitter()
    const faults: string[] = []
    watchPageErrors(
      context as unknown as BrowserContext,
      (url) => url.startsWith('http://127.0.0.1:5192/'),
      (message) => faults.push(message),
    )
    const threw = (page: unknown, message: string) =>
      context.emit('weberror', { page: () => page, error: () => new Error(message) })
    const answered = (status: number, page: unknown) =>
      context.emit('response', {
        url: () => SOUND,
        status: () => status,
        frame: () => ({ page: () => page }),
      })
    return { faults, threw, answered }
  }

  it.each([CHROMIUM, FIREFOX])('leaves the sound out and keeps every other error: %s', (words) => {
    const { faults, threw, answered } = watched()
    answered(404, showdown)
    threw(showdown, words)
    expect(faults).toEqual([])
    threw(showdown, 'x is undefined')
    threw(tabAt('http://127.0.0.1:5186/live/'), words)
    expect(faults).toEqual(['x is undefined', words])
  })

  it('keeps the error of a sound that has its file', () => {
    const { faults, threw, answered } = watched()
    answered(200, showdown)
    threw(showdown, FIREFOX)
    expect(faults).toEqual([FIREFOX])
  })
})

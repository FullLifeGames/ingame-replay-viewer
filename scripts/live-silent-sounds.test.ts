import { EventEmitter } from 'node:events'

import type { BrowserContext } from '@playwright/test'
import { describe, expect, it } from 'vitest'

import { SilentSounds, watchPageErrors } from './live-silent-sounds.ts'

/** The browsers' words for a sound they do not play before the first press: Chromium's, Firefox's. */
const BLOCKED = [
  "play() failed because the user didn't interact with the document first. https://goo.gl/xX8pDD",
  'The play method is not allowed by the user agent or the platform in the current context, possibly because the user denied permission.',
]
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

  // The client keeps each sound's element and plays it again: the music that goes on after a mute, and
  // a sound played twice before its load failed, which leaves two errors for one answer.
  it.each([CHROMIUM, CHROMIUM_AGAIN, FIREFOX])('is no fault, at each play: %s', (message) => {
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

  // A challenge arrives in the friend's window before anyone pressed anything there. The browser holds
  // its sound back, whether the file is there or not.
  it.each(BLOCKED)('is no fault before the first press, with no 404: %s', (message) => {
    const sounds = new SilentSounds<string>()
    expect(sounds.excuses({ ...error, message })).toBe(true)
    expect(sounds.excuses({ ...error, message, tab: undefined })).toBe(false)
    expect(sounds.excuses({ ...error, message, showdown: false })).toBe(false)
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
      context.emit('weberror', { page: () => page, error: () => ({ message }) })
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

  it.each(BLOCKED)('leaves out a sound the browser held back, on Showdown alone: %s', (words) => {
    const { faults, threw } = watched()
    threw(showdown, words)
    expect(faults).toEqual([])
    threw(tabAt('http://127.0.0.1:5186/live/'), words)
    expect(faults).toEqual([words])
  })

  it('keeps the error of a sound that has its file', () => {
    const { faults, threw, answered } = watched()
    answered(200, showdown)
    threw(showdown, FIREFOX)
    expect(faults).toEqual([FIREFOX])
  })
})

// Scene: a run in the battle room missed `errors`, and the message alone did not say whose code threw.
describe('the place of a page error (#252)', () => {
  const TOOLTIPS = 'http://127.0.0.1:5192/js/battle-tooltips.js?a1'
  it.each([
    {
      name: 'a named function',
      frames: [`BattleTooltips.showPokemonTooltip (${TOOLTIPS}:923:20)`, `${TOOLTIPS}:1:1`],
      said: 'boom (at BattleTooltips.showPokemonTooltip, battle-tooltips.js:923:20)',
    },
    {
      name: 'an unnamed one',
      frames: ['http://127.0.0.1:5186/live/room.js:7:9'],
      said: 'boom (at room.js:7:9)',
    },
    { name: 'no frame', frames: [], said: 'boom' },
  ])('stands behind the message: $name', ({ frames, said }) => {
    const context = new EventEmitter()
    const faults: string[] = []
    watchPageErrors(
      context as unknown as BrowserContext,
      () => true,
      (message) => faults.push(message),
    )
    const error = new Error('boom')
    error.stack = ['Error: boom', ...frames.map((frame) => `    at ${frame}`)].join('\n')
    context.emit('weberror', { page: () => ({ url: () => TOOLTIPS }), error: () => error })
    expect(faults).toEqual([said])
  })
})

// Scene: with four of six picked, the mouse still rests where Team Preview's last button was. The
// new client's button there asks for the tooltip of a Pokémon that its request lacks.
describe('the tooltip that Showdown’s client fails on (#252)', () => {
  const GENDER = "Cannot read properties of undefined (reading 'gender')"
  const at = (fn: string, file = 'battle-tooltips.js') =>
    `    at ${fn} (http://127.0.0.1:5192/js/${file}?a1:923:20)`
  const TOOLTIP = at('BattleTooltips.showPokemonTooltip')

  function threw(message: string, frames: readonly string[], showdown = true) {
    const context = new EventEmitter()
    const faults: string[] = []
    watchPageErrors(
      context as unknown as BrowserContext,
      () => showdown,
      (fault) => faults.push(fault),
    )
    const stack = [`TypeError: ${message}`, ...frames].join('\n')
    context.emit('weberror', {
      page: () => ({ url: () => SOUND }),
      error: () => ({ message, stack }),
    })
    return faults
  }

  it.each([TOOLTIP, at('showPokemonTooltip')])('is no fault: %s', (frame) => {
    expect(threw(GENDER, [frame, at('BattleTooltips.showTooltip')])).toEqual([])
  })

  it.each([
    { name: 'another message', message: `${GENDER}!`, frames: [TOOLTIP] },
    { name: 'another function', message: GENDER, frames: [at('BattleTooltips.showTooltip')] },
    { name: 'another file', message: GENDER, frames: [at('showPokemonTooltip', 'room.js')] },
    {
      name: 'the function below the top',
      message: GENDER,
      frames: [at('Pokemon.gender'), TOOLTIP],
    },
    { name: 'no stack', message: GENDER, frames: [] },
  ])('stays a fault: $name', ({ message, frames }) => {
    expect(threw(message, frames)).toHaveLength(1)
  })

  it('stays a fault outside Showdown’s tab', () => {
    expect(threw(GENDER, [TOOLTIP], false)).toHaveLength(1)
  })
})

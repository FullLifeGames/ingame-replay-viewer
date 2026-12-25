// The two views of a game with two screens in Showdown's battle room (#257): the top screen alone
// over Showdown's scene, or both. A made-up third game stands for Black 2, as in room-page.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isRecord } from '../../live/relay'
import { fakePage } from './room-dom-testing'
import { type GameInRoom, roomPage } from './room-page'
import type { Buttons, ViewWord } from './room-port'
import { IN_SCENE_TITLE, viewOf } from './room-views'

vi.mock('../kept-file.ts', () => ({
  indexedBox: () => undefined,
  keptFile: () => ({
    read: () => Promise.resolve(undefined),
    write: () => Promise.resolve('kept'),
    forget: () => Promise.resolve(true),
  }),
}))

/** The page of a game called Tin with two views, and the add-on's port in its hand. */
function tin({ views = true } = {}) {
  const page = fakePage(true, ['tin'])
  const turned: ViewWord[] = []
  const focus = vi.fn()
  const game: GameInRoom = {
    name: 'Tin',
    keptAs: 'tin',
    pickLine: 'Pick your Tin file.',
    licences: './papers.html',
    lines: [],
    passes: () => Promise.resolve(true),
    started: () => true,
    focus,
    sound: { hush: () => undefined, restore: () => undefined, silent: () => undefined },
    look: () => ({ note: undefined, over: false }),
    wake: () => undefined,
    fit: () => ({ look: () => undefined }),
    ...(views && {
      views: {
        place: page.get('tin') as unknown as HTMLElement,
        turned: (view: ViewWord) => turned.push(view),
      },
    }),
  }
  roomPage(game)
  const { heard, say } = page.connect()
  const words = () => heard.flatMap((each) => (isRecord(each) && each.room ? [each.room] : []))
  return { page, turned, focus, words, say }
}

/** The same once the add-on said where Showdown's buttons stand. */
function told(where: Buttons) {
  const made = tin()
  made.say(where)
  return { ...made, button: made.page.get('room-view') }
}

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('which screens the page shows', () => {
  it.each([
    [undefined, false, undefined, 'both'],
    [undefined, false, 'top', 'both'],
    ['inside', false, undefined, 'both'],
    ['inside', false, 'top', 'both'],
    ['under', false, undefined, 'top'],
    ['under', false, 'top', 'top'],
    ['under', false, 'both', 'both'],
    ['under', true, undefined, 'both'],
    ['under', true, 'top', 'both'],
  ] as const)('buttons %s, full screen %s, choice %s: %s', (buttons, full, choice, view) => {
    expect(viewOf({ buttons, full, choice })).toBe(view)
  })
})

describe('the page before the add-on said where the buttons stand', () => {
  // An older add-on lays the frame over Showdown's buttons from turn 1 on, whatever the page shows.
  it('shows both screens, offers no other view and says none', () => {
    const { page, turned, words } = tin()
    expect(page.get('room-view').hidden).toBe(true)
    expect(page.get('tin').inert).toBe(false)
    expect([turned, words()]).toEqual([[], []])
    page.fullScreen(true)
    expect(words()).toEqual([])
  })

  it('goes on as it was in a game with one view', () => {
    const { page, words, say } = tin({ views: false })
    say('under')
    expect(page.has('room-view')).toBe(false)
    expect(page.get('tin').inert).toBe(false)
    expect(words()).toEqual([])
  })
})

describe('the top screen', () => {
  it('comes by itself where the buttons stand under the scene, and shuts the game off', () => {
    const { page, turned, focus, words, button } = told('under')
    expect(turned).toEqual(['top'])
    expect(words()).toEqual(['top'])
    expect([button.hidden, button.disabled, button.textContent]).toEqual([
      false,
      false,
      'Both screens',
    ])
    expect(page.get('tin').inert).toBe(true)
    expect(focus).not.toHaveBeenCalled()
  })

  // Scene: the player writes in Showdown's chat and clicks the picture.
  it('leaves the focus where it is at a press on the picture, not at one on a button', () => {
    const { page, button } = told('under')
    expect(page.keepsFocus('tin')).toBe(true)
    for (const id of ['beside', 'room-kept', 'room-pick'])
      expect(page.keepsFocus(id), id).toBe(false)
    button.click()
    expect(page.keepsFocus('tin')).toBe(false)
  })

  it('is said again to an add-on that asks again', () => {
    const { words, say, turned } = told('under')
    say('under')
    expect(words()).toEqual(['top', 'top'])
    expect(turned).toEqual(['top'])
  })
})

describe('the button of the views', () => {
  it('goes to both screens and back, and gives the game the keys in both alone', () => {
    const { page, turned, focus, words, button } = told('under')
    button.click()
    expect(button.textContent).toBe('Top screen')
    expect(page.get('tin').inert).toBe(false)
    expect(focus).toHaveBeenCalledOnce()
    button.click()
    expect(button.textContent).toBe('Both screens')
    expect(focus).toHaveBeenCalledOnce()
    expect(turned).toEqual(['top', 'both', 'top'])
    expect(words()).toEqual(['top', 'both', 'top'])
  })

  it('is off with its reason where the buttons lie in the scene', () => {
    const { words, turned, button } = told('inside')
    expect([button.hidden, button.disabled, button.title]).toEqual([false, true, IN_SCENE_TITLE])
    expect([turned, words()]).toEqual([[], ['both']])
  })

  // Scene: the player makes a low window higher, and lower again.
  it('brings the player’s own choice back with the buttons', () => {
    const { say, turned, button } = told('inside')
    say('under')
    expect([button.disabled, button.title]).toEqual([false, ''])
    button.click()
    say('inside')
    say('under')
    expect(turned).toEqual(['top', 'both'])
    expect(button.textContent).toBe('Top screen')
  })
})

describe('the views in full screen', () => {
  // Showdown's buttons are out of sight there, so the player picks in the game.
  it('show both screens with the keys, and the top screen again after it', () => {
    const { page, focus, turned, button } = told('under')
    page.fullScreen(true)
    expect(button.textContent).toBe('Top screen')
    expect(focus).toHaveBeenCalledOnce()
    page.fullScreen(false)
    expect(turned).toEqual(['top', 'both', 'top'])
  })

  it('end at a press of "Top screen"', () => {
    const { page, turned, button } = told('under')
    button.click()
    page.fullScreen(true)
    button.click()
    expect(document.fullscreenElement).toBeNull()
    expect(turned).toEqual(['top', 'both', 'top'])
  })
})

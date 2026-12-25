// Black 2's top screen over Showdown's scene, with Showdown's buttons free under it (#257): what
// the add-on says of those buttons, and the frame's place and the keys while the page shows one
// screen.
import { describe, expect, it } from 'vitest'

import { battle, COLUMN, EMERALD_ROOM, playing, SCENE, tab } from './room-view-testing'
import type { RoomSight } from './room-view'
import { OTHER, ROOM } from './testing'

const UNDER = { buttons: 'under' } as const
const INSIDE = { buttons: 'inside', overlaid: true } as const
/** The scene and the 7 px free under it, above the old client's timer button. */
const TOP = { ...SCENE, height: 367 }

const buttonsIn = (words: readonly string[]) =>
  words.filter((word) => word === 'under' || word === 'inside')

/** A tab at Team Preview in a high window, whose page shows the top screen. */
function atTop() {
  const showdown = playing(UNDER)
  showdown.frame.heard.view('top')
  showdown.see(ROOM, UNDER)
  return showdown
}

describe('where Showdown’s buttons stand', () => {
  it('goes to the page once it answered, and once', () => {
    const { frame, see } = playing(UNDER)
    see(ROOM, UNDER)
    frame.words.length = 0
    frame.heard.answered()
    see(ROOM, UNDER)
    expect(buttonsIn(frame.words)).toEqual(['under'])
  })

  // Scene: a low window of the new client. At the battle's end it takes its controls away.
  it('is said no other way when the evidence goes', () => {
    const { frame, see, follow } = playing(INSIDE)
    follow(battle(1))
    expect(buttonsIn(frame.words)).toContain('inside')
    frame.words.length = 0
    follow(battle(9, { ended: true }))
    see(ROOM)
    see(OTHER)
    see(ROOM)
    expect(buttonsIn(frame.words)).toEqual([])
  })

  it('is said once when the player makes the window higher in play', () => {
    const { frame, see, follow } = playing(INSIDE)
    follow(battle(1))
    frame.words.length = 0
    see(ROOM, UNDER)
    see(ROOM, UNDER)
    see(ROOM)
    expect(buttonsIn(frame.words)).toEqual(['under'])
  })

  // Scene: the page in the frame loads anew in play and knows nothing.
  it('is said again to a page that answers again', () => {
    const { frame } = atTop()
    frame.words.length = 0
    frame.heard.answered()
    expect(buttonsIn(frame.words)).toEqual(['under'])
  })

  it('is not said to the page of a game with one screen', () => {
    const { follow, see, press, frames } = tab()
    follow(battle(0, { room: EMERALD_ROOM }))
    see(EMERALD_ROOM, UNDER)
    press()
    frames[0]?.heard.answered()
    see(EMERALD_ROOM, UNDER)
    expect(buttonsIn(frames[0]?.words ?? ['no frame'])).toEqual([])
  })
})

describe('the frame with the top screen', () => {
  it('ends above Showdown’s buttons, before turn 1 and after it', () => {
    const { frame, follow } = atTop()
    expect(frame.place?.frame).toEqual(TOP)
    follow(battle(1))
    expect(frame.place?.frame).toEqual(TOP)
    follow(battle(4))
    expect(frame.place?.frame).toEqual(TOP)
  })

  // Scene: half a screen. The new client puts its chat right under the scene, and the button of the
  // chat's list stands 2 px into the scene.
  it('ends above the chat that begins under the scene', () => {
    const { frame, see } = atTop()
    see(ROOM, { ...UNDER, flush: true })
    expect(frame.place?.frame).toEqual({ ...SCENE, height: 358 })
    const small = { ...SCENE, width: 480, height: 270 }
    see(ROOM, { ...UNDER, scene: small, flush: true })
    expect(frame.place?.frame).toEqual({ ...small, height: 268 })
    see(ROOM, { ...UNDER, scene: small })
    expect(frame.place?.frame).toEqual(small)
  })

  it('reaches the room’s foot with both screens, and goes back', () => {
    const { frame, follow, look } = atTop()
    follow(battle(1))
    frame.heard.view('both')
    look()
    expect(frame.place?.frame).toEqual(COLUMN)
    frame.heard.view('top')
    look()
    expect(frame.place?.frame).toEqual(TOP)
  })

  // Scene: the player pressed the lead's button; the frame takes neither the focus nor the line.
  it('leaves the keys where they are at turn 1 and over a visit to Home', () => {
    const { frame, page, follow, see, look } = atTop()
    page.focus = 'the page'
    look()
    follow(battle(1))
    look()
    expect([page.focus, frame.line]).toEqual(['the page', false])
    see(undefined)
    see(ROOM, UNDER)
    look()
    expect([page.focus, frame.line]).toEqual(['the page', false])
  })

  // Scene: the player pressed a button of our bar, so the focus is in the frame. No key is the game's.
  it('draws no line around a frame with the focus', () => {
    const { frame, page, look } = atTop()
    page.focus = 'game'
    look()
    expect(frame.line).toBe(false)
  })

  it('stays without the keys at "Back to Black 2"', () => {
    const { frame, page, look, press } = atTop()
    frame.heard.back()
    page.focus = 'the button'
    press()
    look()
    expect(frame.place?.frame).toEqual(TOP)
    expect([page.focus, frame.line]).toEqual(['the button', false])
  })

  // Scene: the window gets low in play, so the page goes to both screens by itself.
  it('does not send the keys to the game after a visit it began without them', () => {
    const { frame, page, follow, see, look } = atTop()
    page.focus = 'the page'
    follow(battle(1))
    frame.heard.view('both')
    look()
    see(undefined)
    see(ROOM, INSIDE)
    expect(page.focus).toBe('the page')
  })

  it('gives the keys at turn 1 again once the page shows both screens', () => {
    const { frame, page, follow } = atTop()
    page.focus = 'the page'
    frame.heard.view('both')
    follow(battle(1))
    expect([page.focus, frame.line]).toEqual(['game', true])
  })
})

const standsIn = (words: readonly string[]) =>
  words.filter((word) => word === 'beside' || word === 'over')

/** A tab in play whose page shows both screens and said `chosen` of where they stand. */
function atBoth(chosen: 'auto' | 'side' | 'stacked', more: Partial<RoomSight> = UNDER) {
  const showdown = playing(more)
  showdown.follow(battle(1))
  showdown.frame.heard.view('both')
  showdown.frame.heard.stand(chosen)
  showdown.look()
  return showdown
}

describe('where both screens stand', () => {
  it('is by the window’s shape until the player chooses, and the page hears it', () => {
    const { frame, page, look } = atBoth('auto')
    expect(frame.place?.frame).toEqual(SCENE)
    expect(standsIn(frame.words)).toEqual(['beside'])
    page.size = { width: 768, height: 900 }
    look()
    look()
    expect(frame.place?.frame).toEqual(COLUMN)
    expect(standsIn(frame.words)).toEqual(['beside', 'over'])
  })

  it('is as the player chose it', () => {
    const { frame, look } = atBoth('stacked')
    expect(frame.place?.frame).toEqual(COLUMN)
    frame.heard.stand('side')
    look()
    expect(frame.place?.frame).toEqual(SCENE)
    expect(standsIn(frame.words)).toEqual(['over', 'beside'])
  })

  it('is over the whole room where Showdown’s buttons lie in the scene', () => {
    const { frame } = atBoth('side', INSIDE)
    expect(frame.place?.frame).toEqual(COLUMN)
    expect(standsIn(frame.words)).toEqual(['over'])
  })

  it('leaves the chat’s buttons under the scene free beside each other', () => {
    const { frame, see } = atBoth('side')
    see(ROOM, { ...UNDER, flush: true })
    expect(frame.place?.frame).toEqual({ ...SCENE, height: 358 })
  })

  it('is said again to a page that answers again', () => {
    const { frame } = atBoth('side')
    frame.words.length = 0
    frame.heard.answered()
    expect(standsIn(frame.words)).toEqual(['beside'])
  })

  // Scene: an older page says nothing of where the screens stand, in a wide window.
  it('is as before for a page that says nothing of it', () => {
    const { frame, follow, look } = atTop()
    follow(battle(1))
    frame.heard.view('both')
    look()
    expect(frame.place?.frame).toEqual(COLUMN)
    expect(standsIn(frame.words)).toEqual([])
  })
})

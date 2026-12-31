// The frame in the larger size (#268): the page says the player's choice, and the frame, the chat
// and Showdown's buttons move in one look.
import { describe, expect, it } from 'vitest'

import type { Box } from './room-place'
import type { RoomSight } from './room-view'
import { battle, EMERALD_ROOM, playing, SCENE, type Tab, tab } from './room-view-testing'
import { OTHER, ROOM } from './testing'

/** The new client's room in a window of 1600 x 900. */
const WIDE: Box = { left: -1, top: 56, width: 1181, height: 844 }
const UNDER = { room: WIDE, buttons: 'under' } as const
const TODAY = { ...SCENE, height: 367 }
const LARGE = { ...SCENE, width: 772, height: 624 }
const LARGE_COLUMN = { room: ROOM, width: 772, buttons: 627 }
const SIZE_WORDS = ['grown', 'grows', 'fixed']

/** A battle in play with the top screen over Showdown's buttons; the page said nothing of a size.
 */
function inPlay(more: Partial<RoomSight> = {}) {
  const showdown = playing({ ...UNDER, ...more })
  showdown.follow(battle(1))
  showdown.frame.heard.view('top')
  showdown.look()
  return watched(showdown, showdown.frame)
}

/** The frame's place, the room's column and the answers on the size. */
function watched<Frame extends Tab['frames'][number]>(showdown: Tab, frame: Frame) {
  return {
    ...showdown,
    frame,
    place: () => frame.place?.frame,
    answers: () => frame.words.filter((word) => SIZE_WORDS.includes(word)),
  }
}

/** The same with the frame grown. */
function large(more: Partial<RoomSight> = {}) {
  const showdown = inPlay(more)
  showdown.frame.heard.size('larger')
  showdown.look()
  expect(showdown.place()).toEqual(LARGE)
  expect(showdown.page.column).toEqual(LARGE_COLUMN)
  return showdown
}

describe('the frame of a page that speaks of a size', () => {
  it('grows at `larger`, and the chat and the buttons move in the same look', () => {
    const { look, answers } = large()
    look()
    look()
    expect(answers()).toEqual(['grown'])
  })

  it('goes back to today’s place at `smaller`, and takes the column back', () => {
    const { frame, look, page, place, answers } = large()
    frame.heard.size('smaller')
    look()
    expect(place()).toEqual(TODAY)
    expect(page.column).toBeUndefined()
    look()
    expect(answers()).toEqual(['grown', 'grows'])
  })

  it('stands as today while the page says nothing, with no answer', () => {
    const { page, place, answers, look } = inPlay()
    look()
    expect(place()).toEqual(TODAY)
    expect(page.column).toBeUndefined()
    expect(answers()).toEqual([])
  })

  it('counts in the monitor’s pixels', () => {
    const showdown = inPlay({ room: { ...WIDE, height: 673 } })
    showdown.page.size = { width: 1536, height: 729 }
    showdown.page.ratio = 1.25
    showdown.frame.heard.size('larger')
    showdown.look()
    expect(showdown.place()).toEqual({ ...SCENE, width: 739, height: 465 })
  })

  it('says it again to a page that answers anew', () => {
    const { frame, answers } = large()
    frame.heard.answered()
    expect(answers()).toEqual(['grown', 'grown'])
  })
})

describe('a room that has no place for the larger frame', () => {
  it('keeps today’s frame and says `fixed`', () => {
    const { frame, look, page, place, answers } = inPlay({ flush: true })
    frame.heard.size('larger')
    look()
    expect(place()).toEqual({ ...SCENE, height: 358 })
    expect(page.column).toBeUndefined()
    expect(answers()).toEqual(['fixed'])
  })

  it('takes the size back once the client scales the scene', () => {
    const { see, page, place, answers } = large()
    const scene = { ...SCENE, width: 480, height: 270 }
    see(ROOM, { ...UNDER, scene })
    expect(place()).toEqual(scene)
    expect(page.column).toBeUndefined()
    see(ROOM, UNDER)
    expect(place()).toEqual(LARGE)
    expect(answers()).toEqual(['grown', 'fixed', 'grown'])
  })

  it('takes it back once Showdown draws its buttons into the scene', () => {
    const { see, page, answers } = large()
    see(ROOM, { ...UNDER, buttons: 'inside', overlaid: true })
    expect(page.column).toBeUndefined()
    expect(answers()).toEqual(['grown', 'fixed'])
  })
})

// Scene: the new client's buttons need more place than the frame left them, and the player scrolls
// down to them. In today's size nothing is left to scroll, so the scene is back at once.
describe('a larger frame that the player scrolls', () => {
  const SCROLLED = { ...UNDER, scene: { ...SCENE, top: 16 } }

  function scrolled() {
    const showdown = large()
    showdown.see(ROOM, SCROLLED)
    expect(showdown.page.column).toBeUndefined()
    showdown.see(ROOM, UNDER)
    expect(showdown.place()).toEqual(TODAY)
    expect(showdown.answers()).toEqual(['grown', 'grows'])
    return showdown
  }

  it('goes back to today’s size and stays there', () => {
    const { look, place } = scrolled()
    look()
    expect(place()).toEqual(TODAY)
  })

  it('grows again at the player’s next `larger`', () => {
    const { frame, look, place } = scrolled()
    frame.heard.size('larger')
    look()
    expect(place()).toEqual(LARGE)
  })

  // Scene: today's size overflows too, so the column stays scrolled, and the player presses
  // "Larger" there. A scrolled room has no place for the larger frame, which must not take the
  // button away.
  it('keeps the button at a `larger` in a column still scrolled, and grows once it is back', () => {
    const { frame, see, place, answers } = scrolled()
    see(ROOM, SCROLLED)
    frame.heard.size('larger')
    see(ROOM, SCROLLED)
    expect(answers()).toEqual(['grown', 'grows'])
    see(ROOM, UNDER)
    expect(place()).toEqual(LARGE)
  })

  // Scene: the window turns narrow, to one panel, while the column is still scrolled. No scrolling
  // brings the larger frame back there, so the button goes.
  it('takes the button away once the window turns too narrow, scrolled or not', () => {
    const { page, see, answers } = scrolled()
    see(ROOM, SCROLLED)
    page.size = { width: 620, height: 900 }
    const room = { ...WIDE, width: 621 }
    see(ROOM, { ...SCROLLED, room, scene: { ...SCROLLED.scene, width: 620, height: 349 } })
    expect(answers()).toEqual(['grown', 'grows', 'fixed'])
  })

  it('grows again in a window of another size', () => {
    const { page, look, place } = scrolled()
    page.size = { width: 1610, height: 900 }
    look()
    expect(place()).toEqual(LARGE)
  })
})

describe('the room’s column', () => {
  it('goes at once when another room shows, and comes back with the frame', () => {
    const { see, page, answers } = large()
    see(OTHER, UNDER)
    expect(page.column).toBeUndefined()
    see(ROOM, UNDER)
    expect(page.column).toEqual(LARGE_COLUMN)
    expect(answers()).toEqual(['grown'])
  })

  it('goes at "Back to Showdown’s view", before the next look', () => {
    const { frame, page, press, look } = large()
    frame.heard.back()
    expect(page.column).toBeUndefined()
    press()
    look()
    expect(page.column).toEqual(LARGE_COLUMN)
  })

  it('goes at "Close the game"', () => {
    const { frame, page } = large()
    frame.heard.closed()
    expect(page.column).toBeUndefined()
  })

  it('goes with a room that the client closed', () => {
    const { follow, rooms, look, page } = large()
    follow(battle(1, { room: OTHER }))
    rooms.delete(ROOM)
    look()
    expect(page.column).toBeUndefined()
  })

  it('follows its room to another ID', () => {
    const { follow, see, page } = large()
    const renamed = `${ROOM}-k2j4h5pw`
    follow(battle(1, { room: renamed }))
    see(renamed, UNDER)
    expect(page.column).toEqual({ ...LARGE_COLUMN, room: renamed })
  })
})

// Scene: a low window grows, and the page is busy with the game before it says what it shows.
it('waits for the page’s word on the screens before it grows', () => {
  const { see, look, frame, page, place, answers } = large()
  see(ROOM, { ...UNDER, buttons: 'inside', overlaid: true })
  frame.heard.view('both')
  see(ROOM, UNDER)
  expect(place()).toEqual(TODAY)
  expect(page.column).toBeUndefined()
  expect(answers()).toEqual(['grown', 'fixed'])
  frame.heard.view('top')
  look()
  expect(place()).toEqual(LARGE)
})

it('grows with both screens beside each other', () => {
  const { frame, look, place, page } = large()
  frame.heard.view('both')
  frame.heard.stand('side')
  look()
  expect(place()).toEqual({ ...SCENE, width: 864, height: 371 })
  expect(page.column).toEqual({ room: ROOM, width: 864, buttons: 374 })
})

it('grows for Emerald, too', () => {
  const showdown = tab()
  showdown.follow(battle(1, { room: EMERALD_ROOM }))
  showdown.see(EMERALD_ROOM, UNDER)
  showdown.press()
  const [frame] = showdown.frames
  if (frame === undefined) throw new Error('no frame came')
  frame.heard.answered()
  frame.heard.waits(false)
  frame.heard.size('larger')
  showdown.look()
  expect(frame.place?.frame).toEqual({ ...SCENE, width: 724, height: 528 })
  expect(showdown.page.column).toEqual({ room: EMERALD_ROOM, width: 724, buttons: 531 })
})

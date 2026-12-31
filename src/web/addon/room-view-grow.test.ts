// A low window that grows in play (#270). There Showdown draws its buttons into the scene, so Black
// 2's page shows both screens. Once the buttons stand under the scene the page goes back to the top
// screen by itself, but busy with the game it takes up to half a second to say so.
import { describe, expect, it } from 'vitest'

import type { RoomSight } from './room-view'
import { battle, COLUMN, EMERALD_ROOM, playing, SCENE, tab } from './room-view-testing'
import { ROOM } from './testing'

const UNDER = { buttons: 'under' } as const
const INSIDE = { buttons: 'inside', overlaid: true } as const
/** The top screen's place, which leaves Showdown's buttons under the scene free. */
const TOP = { ...SCENE, height: 367 }

/** A low window in play; the page said `both`, and that the player wants them stacked. */
function low() {
  const showdown = playing(INSIDE)
  showdown.follow(battle(1))
  showdown.frame.heard.view('both')
  showdown.frame.heard.stand('stacked')
  showdown.look()
  expect(showdown.frame.place?.frame).toEqual(COLUMN)
  const grow = (more: Partial<RoomSight> = {}) => {
    showdown.see(ROOM, { ...UNDER, ...more })
  }
  return { ...showdown, grow, place: () => showdown.frame.place?.frame }
}

describe('the frame of a low window that grows', () => {
  it('leaves Showdown’s buttons free at the very look that finds them under the scene', () => {
    const { grow, place, look, frame } = low()
    frame.words.length = 0
    grow()
    expect(place()).toEqual(TOP)
    expect(frame.words).toContain('under')
    look()
    look()
    expect(place()).toEqual(TOP)
  })

  it('keeps that place once the page shows the top screen', () => {
    const { grow, place, look, frame } = low()
    grow()
    frame.heard.view('top')
    look()
    expect(place()).toEqual(TOP)
  })

  // Scene: the player chose both screens, stacked, in a high window before.
  it('takes both screens’ place again once the page says that it shows them', () => {
    const { grow, place, look, frame } = low()
    grow()
    frame.heard.view('both')
    frame.heard.stand('stacked')
    look()
    expect(place()).toEqual(COLUMN)
  })

  it('leaves the chat’s buttons right under the scene free, too', () => {
    const { grow, place } = low()
    grow({ flush: true })
    expect(place()).toEqual({ ...SCENE, height: 358 })
  })

  // Scene: the player drags the window's edge up and down faster than the page answers. Its `top` to
  // the first growth and its `both` to the low window between come before its last word.
  it('waits for the answer to the last word it said', () => {
    const { grow, see, place, look, frame } = low()
    grow()
    see(ROOM, INSIDE)
    expect(place()).toEqual(COLUMN)
    grow()
    for (const word of ['top', 'both'] as const) {
      frame.heard.view(word)
      look()
      expect(place()).toEqual(TOP)
    }
    frame.heard.view('both')
    look()
    expect(place()).toEqual(COLUMN)
  })

  // Scene: the page loads anew before it answered; it hears where the buttons stand again.
  it('waits for one word alone of a page that answers anew', () => {
    const { grow, see, place, look, frame } = low()
    grow()
    see(ROOM, INSIDE)
    grow()
    frame.heard.answered()
    look()
    expect(place()).toEqual(TOP)
    frame.heard.view('both')
    look()
    expect(place()).toEqual(COLUMN)
  })

  // Scene: the frame has just opened in a low window, and the window grows, or goes high, low and
  // high, before the page said which screens it shows.
  it.each([1, 2])(
    'waits for each word it said before the page’s first, grown %i times',
    (times) => {
      const { frame, follow, see, look } = playing(INSIDE)
      follow(battle(1))
      for (let time = 0; time < times; time += 1) {
        see(ROOM, INSIDE)
        see(ROOM, UNDER)
      }
      const answer = (word: 'both' | 'top') => {
        frame.heard.answers()
        frame.heard.view(word)
        frame.heard.stand('stacked')
        look()
      }
      for (let word = 1; word < 2 * times; word += 1) {
        answer('both')
        expect(frame.place?.frame).toEqual(TOP)
      }
      answer('both')
      expect(frame.place?.frame).toEqual(COLUMN)
    },
  )

  it('waits for no word of a page that never said which screens it shows', () => {
    const { frame, follow, see } = playing(INSIDE)
    follow(battle(1))
    see(ROOM, UNDER)
    expect(frame.place?.frame).toEqual(COLUMN)
  })

  it('stands at once where it belongs for Emerald', () => {
    const { follow, see, press, frames } = tab()
    follow(battle(1, { room: EMERALD_ROOM }))
    see(EMERALD_ROOM, INSIDE)
    press()
    frames[0]?.heard.answered()
    frames[0]?.heard.waits(false)
    see(EMERALD_ROOM, INSIDE)
    expect(frames[0]?.place?.frame).toEqual(TOP)
    see(EMERALD_ROOM, UNDER)
    expect(frames[0]?.place?.frame).toEqual(TOP)
    expect(frames[0]?.words).not.toContain('under')
  })
})

// Scene: a turn plays, and the old client shows Skip and Timer alone, under the scene in a low window
// too. Or the battle is over, and either client shows its last buttons there.
describe('the frame of a low window that grows while no request shows', () => {
  const LOW = { width: 1100, height: 560 }
  const HIGH = { width: 1100, height: 620 }
  /** Both screens, from the scene's top to the window's foot. */
  const both = ({ height }: typeof LOW) => ({ ...SCENE, height: height - SCENE.top })
  const SKIP = { buttons: undefined, bare: true } as const

  function playingTurn() {
    const showdown = low()
    showdown.page.size = LOW
    showdown.look()
    showdown.see(ROOM, SKIP)
    showdown.look()
    expect(showdown.place()).toEqual(both(LOW))
    expect(showdown.frame.words).not.toContain('under')
    return showdown
  }

  it('leaves Skip and Timer free at the first look at the higher window', () => {
    const { page, look, place, frame } = playingTurn()
    page.size = HIGH
    look()
    expect(place()).toEqual(TOP)
    expect(frame.words).toContain('under')
  })

  it('stands over the scene’s buttons again once a request opens in the low window', () => {
    const { page, look, see, place, frame } = playingTurn()
    page.size = HIGH
    look()
    page.size = LOW
    see(ROOM, INSIDE)
    frame.heard.view('top')
    frame.heard.view('both')
    look()
    expect(place()).toEqual(both(LOW))
  })

  // Scene: the client takes its controls away for a moment to draw them anew.
  it('stays where it is while no control shows at all', () => {
    const { page, look, see, place } = playingTurn()
    see(ROOM, {})
    page.size = HIGH
    look()
    expect(place()).toEqual(both(HIGH))
  })
})

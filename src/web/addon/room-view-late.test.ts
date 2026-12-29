import { describe, expect, it } from 'vitest'

import { battle, EMERALD_ROOM, playing, SCENE, tab } from './room-view-testing'
import { ROOM } from './testing'

// Scene: the player reloads Showdown's page in the middle of a battle (#260). The tab came late, so
// the button stays, and the frame leaves Showdown's buttons free until our page has a game to show.

const PLAY = 'Play in Black 2'
const BACK = 'Back to Black 2'
/** The button while the game goes to the battle's turn, which the page's own bar says out of sight. */
const CATCHING = `${BACK}\nBlack 2 is catching up.`
const late = (turn: number) => battle(turn, { late: true })

describe('the button in a tab that came late', () => {
  it('stands at every turn until the battle ends', () => {
    const { follow, see, page, look } = tab(late(8))
    see(ROOM)
    for (const turn of [8, 9, 20]) {
      follow(late(turn))
      look()
      expect(page.button?.text).toBe(PLAY)
    }
    follow(battle(20, { late: true, ended: true }))
    expect(page.button).toBeUndefined()
  })

  it('stands again after "Close the game", and only there', () => {
    const { follow, see, page, press, frames } = tab(late(8))
    see(ROOM)
    press()
    follow(late(9))
    frames[0]?.heard.closed()
    expect(frames[0]?.gone).toBe(true)
    expect(page.button?.text).toBe(PLAY)
    const early = playing()
    early.follow(battle(9))
    early.frame.heard.closed()
    expect(early.page.button).toBeUndefined()
  })
})

describe('the frame that opens at a later turn', () => {
  /** The button pressed at `first`, and the page there, which waits. */
  function pressed(overlaid: boolean, first = late(8)) {
    const showdown = tab(first)
    showdown.see(ROOM, { overlaid })
    showdown.press()
    const [frame] = showdown.frames
    if (frame === undefined) throw new Error('no frame came')
    const early = [frame.place, showdown.page.button?.text]
    frame.heard.answered()
    frame.heard.waits(true)
    showdown.look()
    return { ...showdown, frame, early }
  }

  it.each([
    [late(8), CATCHING],
    [battle(1), BACK],
  ])('leaves the buttons in a low window free, at %o', (first, text) => {
    const { frame, page, follow, look, early } = pressed(true, first)
    expect(early).toEqual([undefined, BACK])
    expect([frame.place, page.button?.text]).toEqual([undefined, text])
    follow({ ...first, turn: first.turn + 1 })
    expect(frame.place).toBeUndefined()
    expect(page.quiet).toBe(false)
    frame.heard.waits(false)
    look()
    expect(frame.place).toBeDefined()
    expect([page.focus, frame.line, page.button]).toEqual(['game', true, undefined])
  })

  // Scene: the player went back to Showdown's view in a high window while the game catches up.
  it('is on its way on the button too that the player went back by', () => {
    const { frame, page, press, look } = pressed(false)
    expect(page.button).toBeUndefined()
    frame.heard.back()
    expect(page.button?.text).toBe(CATCHING)
    press()
    expect([page.button, frame.place === undefined]).toEqual([undefined, false])
    frame.heard.back()
    frame.heard.waits(false)
    look()
    expect(page.button?.text).toBe(BACK)
  })

  it('is not on its way before turn 2', () => {
    const { frame, page, follow } = pressed(true, battle())
    expect(page.button?.text).toBe(BACK)
    follow(battle(1))
    frame.heard.back()
    expect(page.button?.text).toBe(BACK)
    follow(battle(2))
    expect(page.button?.text).toBe(CATCHING)
  })

  it('names Emerald on its button', () => {
    const { see, press, frames, look, page } = tab(battle(8, { late: true, room: EMERALD_ROOM }))
    see(EMERALD_ROOM, { overlaid: true })
    press()
    frames[0]?.heard.answered()
    frames[0]?.heard.waits(true)
    look()
    expect(page.button?.text).toBe('Back to Emerald\nEmerald is catching up.')
  })

  it('comes without the keys to a player who types', () => {
    const { frame, page, look } = pressed(true)
    Object.assign(page, { focus: ROOM, typing: true })
    frame.heard.waits(false)
    look()
    expect(frame.place).toBeDefined()
    expect(page.focus).toBe(ROOM)
  })

  it('ends at the scene in a high window, and reaches the room’s foot with the game', () => {
    const { frame, look } = pressed(false)
    expect(frame.place?.frame).toEqual(SCENE)
    frame.heard.waits(false)
    look()
    expect(frame.place?.frame.height).toBeGreaterThan(SCENE.height)
  })

  // Scene: the page asks for the game file first, then the game catches up.
  it('leaves the buttons free again after the prompt', () => {
    const { frame, look } = pressed(true)
    frame.heard.waits(false)
    look()
    expect(frame.place).toBeDefined()
    frame.heard.waits(true)
    look()
    expect(frame.place).toBeUndefined()
  })

  it('stays where the player brings it back meanwhile', () => {
    const { frame, press, look } = pressed(true)
    press()
    look()
    expect(frame.place).toBeDefined()
  })

  // Scene: the tab joined as a guest; the press makes the add-on join again, and turn 8 comes then.
  it('counts as late where the turn comes only after the press', () => {
    const { frame, follow } = pressed(true, late(0))
    follow(late(8))
    expect(frame.place).toBeUndefined()
  })

  // Scene: the page server is of an older build: it says nothing of its wait and refuses the turn.
  it('comes a second after the answer of a page that says nothing', () => {
    const showdown = tab(late(8))
    showdown.see(ROOM, { overlaid: true })
    showdown.press()
    showdown.frames[0]?.heard.answered()
    showdown.page.now += 1_000
    showdown.look()
    expect(showdown.frames[0]?.place).toBeDefined()
  })
})

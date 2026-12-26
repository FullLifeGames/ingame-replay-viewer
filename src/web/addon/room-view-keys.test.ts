// Who has the keys in Showdown's battle room (#247, #248): the game or Showdown's page.

import { describe, expect, it } from 'vitest'

import { REJOIN_MS } from './room-view'
import { battle, playing, tab } from './room-view-testing'
import { OTHER, ROOM } from './testing'

describe('the keys', () => {
  it('stay with the chat over a visit elsewhere when the chat had them', () => {
    const { see, page, look, frame } = playing()
    look()
    page.focus = ROOM
    look()
    expect(frame.line).toBe(false)
    see(OTHER)
    page.focus = ROOM
    see(ROOM)
    look()
    expect(page.focus).toBe(ROOM)
  })

  // Scene: a click on Home takes the focus from the game before the room goes, and Showdown gives
  // it to the chat as the room comes back.
  it('come back to the game when it had them until the player left the room', () => {
    const { see, page, look } = playing()
    look()
    page.focus = 'the tab bar'
    look()
    see(undefined)
    page.focus = ROOM
    see(ROOM)
    expect(page.focus).toBe('game')
    look()
    expect(page.focus).toBe('game')
  })
})

// Scene: the player picks the lead with Showdown's own button, so the focus is on Showdown's page.
describe('the keys at the battle’s begin', () => {
  /** A tab whose player has just pressed a button of Showdown's, the focus at `at`. */
  const picked = (at: string) => {
    const showdown = playing()
    showdown.look()
    showdown.page.focus = at
    showdown.look()
    return showdown
  }

  it('go to the game', () => {
    const { follow, page, frame } = picked('the page')
    follow(battle(1))
    expect([page.focus, frame.line]).toEqual(['game', true])
  })

  // Showdown's own client puts the focus into its empty chat box at a press of its buttons.
  it('go to the game from a chat box without text, and stay there', () => {
    const { follow, look, page } = picked(ROOM)
    follow(battle(1))
    look()
    expect(page.focus).toBe('game')
  })

  it.each([ROOM, 'another panel'])('stay with a player who is typing in %s', (at) => {
    const { follow, look, page, frame } = picked(at)
    page.typing = true
    follow(battle(1))
    look()
    expect([page.focus, frame.line]).toEqual([at, false])
  })

  it('go to the game this one time, and not at a later turn or a new join', () => {
    const { follow, page, look, rooms } = picked('the page')
    follow(battle(1))
    page.focus = ROOM
    follow(battle(2))
    expect(page.focus).toBe(ROOM)
    rooms.delete(ROOM)
    follow(undefined)
    page.now = REJOIN_MS - 1
    look()
    rooms.add(ROOM)
    follow(battle(2))
    expect(page.focus).toBe(ROOM)
  })

  it('do not go into a frame that is out of sight, nor to it later', () => {
    const { follow, see, page } = picked(ROOM)
    see(OTHER)
    follow(battle(1))
    expect(page.focus).toBe(ROOM)
    see(ROOM)
    expect(page.focus).toBe(ROOM)
  })

  it('stay with Showdown’s view', () => {
    const { follow, page, frame } = picked('the page')
    frame.heard.back()
    page.focus = ROOM
    follow(battle(1))
    expect(page.focus).toBe(ROOM)
  })
})

// Scene: the player clicks into the chat and presses our button. Showdown's client keeps the focus
// there, and the page in the frame takes a moment to answer.
describe('the keys at a press from the chat', () => {
  /** The press at turn 1, three looks, and then the page's answer. */
  const pressedFromChat = (typing: boolean) => {
    const showdown = tab()
    showdown.follow(battle(1))
    showdown.page.focus = ROOM
    showdown.page.typing = typing
    showdown.see(ROOM)
    showdown.press()
    for (let looks = 0; looks < 3; looks += 1) showdown.look()
    showdown.frames[0]?.heard.answered()
    showdown.look()
    return [showdown.page.focus, showdown.frames[0]?.line]
  }

  it('go to the game once the page answers, from a chat box without text', () => {
    expect(pressedFromChat(false)).toEqual(['game', true])
  })

  it('stay with a player who has text in the chat', () => {
    expect(pressedFromChat(true)).toEqual([ROOM, false])
  })
})

// The frame before turn 1 where Showdown's controls lie in the scene, as in a low window of the new
// client: while our page waits for the battle, the frame clears Showdown's view, and it comes back
// when the battle begins.
import { describe, expect, it } from 'vitest'

import { battle, playing, SCENE } from './room-view-testing'
import type { Tab } from './room-view-testing'
import { OTHER, ROOM } from './testing'

const IN_SCENE = { overlaid: true }
const BACK = 'Back to Black 2'

/** A tab at Team Preview with the controls in the scene and the page waiting for the battle. */
function waiting() {
  const showdown = playing()
  showdown.see(ROOM, IN_SCENE)
  showdown.frame.heard.waits(true)
  showdown.look()
  return showdown
}

/** The frame is there in sight, or away with the way back on the scene. */
const where = ({ frames, page }: Tab) => ({
  frame: frames[0]?.place === undefined ? 'away' : 'there',
  button: page.button?.text,
})
const THERE = { frame: 'there', button: undefined }
const AWAY = { frame: 'away', button: BACK }

describe('the frame over Showdown’s lead buttons', () => {
  it('stays while the page asks for something, such as its game file', () => {
    const showdown = playing()
    showdown.see(ROOM, IN_SCENE)
    expect(where(showdown)).toEqual(THERE)
  })

  it('clears the view once the page waits, silent and without the keys', () => {
    const showdown = waiting()
    const { frame, page } = showdown
    expect(where(showdown)).toEqual(AWAY)
    expect([page.focus, page.quiet, frame.line]).toEqual(['nothing', false, false])
    expect(frame.words.at(-1)).toBe('hidden')
  })

  it('stays where Showdown’s controls stand under the scene', () => {
    const showdown = playing()
    showdown.frame.heard.waits(true)
    showdown.see(ROOM)
    expect(where(showdown)).toEqual(THERE)
    expect(showdown.page.focus).toBe('game')
  })

  it('comes back with the keys when the battle begins, over the buttons', () => {
    const showdown = waiting()
    showdown.see(ROOM, IN_SCENE)
    showdown.follow(battle(1))
    expect(where(showdown)).toEqual(THERE)
    expect([showdown.page.focus, showdown.frame.line]).toEqual(['game', true])
    showdown.look()
    expect(where(showdown)).toEqual(THERE)
  })

  // Scene: the player writes in the chat while the opponent picks the lead.
  it('comes back without the keys to a player who types', () => {
    const showdown = waiting()
    Object.assign(showdown.page, { focus: ROOM, typing: true })
    showdown.follow(battle(1))
    expect(where(showdown)).toEqual(THERE)
    expect(showdown.page.focus).toBe(ROOM)
  })

  it('comes back at once in a window made higher, which puts the controls under the scene', () => {
    const showdown = waiting()
    showdown.see(ROOM)
    expect(where(showdown)).toEqual(THERE)
    expect(showdown.page.focus).toBe('game')
    showdown.see(ROOM, IN_SCENE)
    expect(where(showdown)).toEqual(AWAY)
  })

  // Scene: the game's build fails, or the add-on loses the battle: the page has a sentence.
  it('comes back once the page has something for the player to read', () => {
    const showdown = waiting()
    showdown.frame.heard.waits(false)
    showdown.look()
    expect(where(showdown)).toEqual(THERE)
  })

  it('stays when the player presses the way back to it, before and after the start', () => {
    const showdown = waiting()
    showdown.press()
    expect(where(showdown)).toEqual(THERE)
    expect(showdown.page.focus).toBe('game')
    showdown.look()
    showdown.frame.heard.waits(true)
    showdown.look()
    expect(where(showdown)).toEqual(THERE)
  })

  // Scene: the player looks at Showdown's view at the prompt and comes back, then picks the file.
  it('still clears the view after a way back that was pressed before the frame ever did', () => {
    const showdown = playing()
    showdown.see(ROOM, IN_SCENE)
    showdown.frame.heard.back()
    showdown.press()
    expect(where(showdown)).toEqual(THERE)
    showdown.frame.heard.waits(true)
    showdown.look()
    expect(where(showdown)).toEqual(AWAY)
  })

  it('keeps the frame for good once the player brought a cleared one back', () => {
    const showdown = waiting()
    showdown.press()
    showdown.frame.heard.back()
    showdown.press()
    showdown.look()
    expect(where(showdown)).toEqual(THERE)
  })

  it('goes again when the player then sends it away, and stays away at the start', () => {
    const showdown = waiting()
    showdown.press()
    showdown.frame.heard.back()
    showdown.follow(battle(1))
    expect(where(showdown)).toEqual(AWAY)
  })

  it('stays away at the start from a player who went back to Showdown’s view by hand', () => {
    const showdown = playing()
    showdown.frame.heard.back()
    showdown.see(ROOM, IN_SCENE)
    showdown.frame.heard.waits(true)
    showdown.follow(battle(1))
    expect(where(showdown)).toEqual(AWAY)
  })

  it('changes nothing once the battle began', () => {
    const showdown = playing()
    showdown.follow(battle(1))
    showdown.see(ROOM, IN_SCENE)
    showdown.frame.heard.waits(true)
    showdown.look()
    expect(where(showdown)).toEqual(THERE)
    expect(showdown.frame.place).toMatchObject({ frame: { top: SCENE.top } })
  })

  it('stays clear after a visit to another room', () => {
    const showdown = waiting()
    showdown.see(OTHER)
    expect(where(showdown)).toEqual({ frame: 'away', button: undefined })
    showdown.see(ROOM, IN_SCENE)
    expect(where(showdown)).toEqual(AWAY)
  })
})

import { describe, expect, it } from 'vitest'

import { RELAY_KEYS, RELAY_VERSION } from '../../live/relay'
import { REJOIN_MS } from './room-view'
import { battle, COLUMN, playing, SCENE, tab } from './room-view-testing'
import type { Tab } from './room-view-testing'
import { OTHER, ROOM } from './testing'

describe('the button over the scene', () => {
  it('shows at Team Preview and at turn 1, and not past it', () => {
    const { follow, see, page } = tab()
    see(ROOM)
    expect(page.button).toBeUndefined()
    follow(battle(0))
    expect(page.button).toMatchObject({ text: 'Play in Black 2', left: 200, top: 66, scale: 1 })
    follow(battle(1))
    expect(page.button?.text).toBe('Play in Black 2')
    follow(battle(2))
    expect(page.button).toBeUndefined()
  })

  it('shows for a battle that was there before the view', () => {
    const { see, page } = tab(battle())
    see(ROOM)
    expect(page.button?.text).toBe('Play in Black 2')
  })

  it('stays away from an ended battle and from a format that Black 2 does not play', () => {
    const { follow, see, page } = tab()
    see(ROOM)
    follow(battle(1, { ended: true }))
    expect(page.button).toBeUndefined()
    const random = 'battle-gen5randombattle-7'
    see(random)
    follow(battle(0, { room: random }))
    expect(page.button).toBeUndefined()
  })

  it('goes with its room', () => {
    const { follow, see, page } = tab()
    follow(battle())
    expect(page.button).toBeUndefined()
    see(OTHER)
    expect(page.button).toBeUndefined()
    see(ROOM)
    expect(page.button).toBeDefined()
    see(undefined)
    expect(page.button).toBeUndefined()
  })

  it('costs no look at the page while there is nothing to show', () => {
    const { follow, look, waiting } = tab()
    look()
    expect(waiting()).toBe(0)
    follow(battle(5))
    look()
    expect(waiting()).toBe(0)
    follow(battle(0))
    look()
    expect(waiting()).toBe(1)
  })
})

describe('the press', () => {
  it('opens the frame over the scene, with the keys and without Showdown’s sound', () => {
    const { frame, page, frames, look } = playing()
    look()
    expect(frames).toHaveLength(1)
    expect(frame.game).toBe('Black 2')
    expect(frame.place).toEqual({ frame: SCENE, cut: 0 })
    expect([page.focus, frame.line, page.quiet]).toEqual(['game', true, true])
    expect(page.button).toBeUndefined()
  })

  it('writes nothing into the store: the page joins by itself (ADR 0011)', () => {
    const { store } = playing()
    for (const key of Object.values(RELAY_KEYS)) expect(store.get(key)).toBeUndefined()
  })

  // Scene: the page takes a moment, and the player writes in the chat meanwhile.
  it('leaves the chat its keys when the page answers late', () => {
    const { follow, see, press, frames, page, look } = tab()
    follow(battle())
    see(ROOM)
    press()
    page.focus = ROOM
    look()
    frames[0]?.heard.answered()
    look()
    expect(page.focus).toBe(ROOM)
  })
})

describe('the frame', () => {
  it('reaches the foot of the room from turn 1 on, also while the tab joins anew', () => {
    const { frame, follow } = playing()
    follow(battle(1))
    expect(frame.place?.frame).toEqual(COLUMN)
    follow(battle(0))
    expect(frame.place?.frame).toEqual(COLUMN)
  })

  it('hides in any other room, silent, and comes back as it was', () => {
    const { frame, frames, see, page } = playing()
    for (const room of [OTHER, undefined]) {
      frame.words.length = 0
      see(room)
      expect(frame.place).toBeUndefined()
      expect([page.focus, page.quiet, frame.line]).toEqual(['nothing', false, false])
      see(ROOM)
      expect(frame.place).toBeDefined()
      expect(frame.words).toEqual(['hidden', 'shown'])
      expect([page.focus, page.quiet]).toEqual(['game', true])
    }
    expect(frames).toHaveLength(1)
    expect(frame.gone).toBe(false)
  })

  // Scene: a room of the new client scrolls under its bar.
  it('is cut where the scene lies above its room, and hides once all of it does', () => {
    const { frame, see } = playing()
    see(ROOM, { scene: { ...SCENE, top: -44 } })
    expect(frame.place).toEqual({ frame: { ...SCENE, top: -44 }, cut: 100 })
    see(ROOM, { scene: { ...SCENE, top: -304 } })
    expect(frame.place).toBeUndefined()
  })

  it('tells a page that answers out of sight that it is hidden', () => {
    const { frame, see } = playing()
    see(OTHER)
    frame.words.length = 0
    frame.heard.answered()
    expect(frame.words).toEqual(['hidden'])
  })
})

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

describe("Showdown's view", () => {
  it('comes back at the player’s word, and the button brings the game back at any turn', () => {
    const { frame, frames, page, follow, press, look } = playing()
    follow(battle(4))
    frame.words.length = 0
    frame.heard.back()
    expect(frame.place).toBeUndefined()
    expect([page.focus, page.quiet]).toEqual(['nothing', false])
    expect(page.button?.text).toBe('Back to Black 2')
    page.focus = ROOM
    look()
    press()
    expect(frame.place?.frame).toEqual(COLUMN)
    expect([page.focus, page.quiet]).toEqual(['game', true])
    expect(frame.words).toEqual(['hidden', 'shown'])
    expect(page.button).toBeUndefined()
    expect(frames).toHaveLength(1)
  })

  it('stays over a visit to another room', () => {
    const { frame, see, page } = playing()
    frame.heard.back()
    see(OTHER)
    expect(page.button).toBeUndefined()
    see(ROOM)
    expect(frame.place).toBeUndefined()
    expect(page.button?.text).toBe('Back to Black 2')
  })
})

// Scene: the game played the battle out, or stopped, and the player presses "Close the game".
describe('the close', () => {
  it('takes the frame down with what the page got, and no button comes back past turn 1', () => {
    const { frame, page, follow, look, store, waiting } = playing()
    store.set(RELAY_KEYS.wanted, { version: RELAY_VERSION, at: 1 })
    follow(battle(9))
    frame.heard.closed()
    expect(frame.gone).toBe(true)
    expect(frame.place).toBeUndefined()
    expect([page.focus, page.quiet]).toEqual(['nothing', false])
    expect(page.button).toBeUndefined()
    expect(store.get(RELAY_KEYS.wanted)).toBeUndefined()
    look()
    expect(page.button).toBeUndefined()
    expect(waiting()).toBe(0)
  })

  it('brings no button after the battle’s end, also from Showdown’s view', () => {
    const { frame, page, follow } = playing()
    frame.heard.back()
    follow(battle(1, { ended: true }))
    expect(page.button?.text).toBe('Back to Black 2')
    frame.heard.closed()
    expect(page.button).toBeUndefined()
  })
})

describe('the end of the frame', () => {
  /** The store of a page that joined. */
  const joined = ({ store }: Tab) => {
    store.set(RELAY_KEYS.wanted, { version: RELAY_VERSION, at: 1 })
  }

  it('comes with the room, and takes back what the page got', () => {
    const showdown = playing()
    joined(showdown)
    const { rooms, follow, frame, page, store, waiting, look } = showdown
    rooms.delete(ROOM)
    follow(undefined)
    expect(frame.gone).toBe(true)
    expect(page.quiet).toBe(false)
    expect(page.button).toBeUndefined()
    expect(store.get(RELAY_KEYS.wanted)).toBeUndefined()
    look()
    expect(waiting()).toBe(0)
  })

  it('does not come with the battle’s end while the room stays open', () => {
    const showdown = playing()
    joined(showdown)
    const { frame, follow, see } = showdown
    follow(battle(9, { ended: true }))
    expect(frame.place).toBeDefined()
    follow(undefined)
    expect(frame.place).toBeDefined()
    follow(battle(0, { room: OTHER }))
    see(OTHER)
    see(ROOM)
    expect(frame.place).toBeDefined()
    expect(frame.gone).toBe(false)
  })

  it('comes with the press in a second battle', () => {
    const showdown = playing()
    joined(showdown)
    const { frame, frames, follow, see, press, store } = showdown
    follow(battle(9, { ended: true }))
    follow(battle(0, { room: OTHER }))
    see(OTHER)
    expect(frame.gone).toBe(false)
    press()
    expect(frame.gone).toBe(true)
    expect(store.get(RELAY_KEYS.wanted)).toBeUndefined()
    expect(frames).toHaveLength(2)
    expect(frames[1]?.place?.frame).toEqual(SCENE)
  })

  // Scene: the tab joined as a guest. The press makes the add-on leave the room and join it again,
  // and the client closes the room in between.
  it('does not come while the add-on joins the room again', () => {
    const { frame, rooms, see, page } = playing()
    rooms.delete(ROOM)
    see(undefined)
    page.now += REJOIN_MS - 1
    see(undefined)
    expect(frame.gone).toBe(false)
    rooms.add(ROOM)
    see(ROOM)
    expect(frame.place).toBeDefined()
    // The room went for good, and the server never said so: the connection was down.
    rooms.delete(ROOM)
    see(undefined)
    page.now += REJOIN_MS
    see(undefined)
    expect(frame.gone).toBe(true)
  })

  it('comes when the player goes back from a page that never answered, and the button returns', () => {
    const { follow, see, press, frames, page } = tab()
    follow(battle())
    see(ROOM)
    press()
    frames[0]?.heard.closed()
    expect(frames[0]?.gone).toBe(true)
    expect(page.button?.text).toBe('Play in Black 2')
    press()
    expect(frames).toHaveLength(2)
  })
})

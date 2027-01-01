// What reaches Black 2 in Showdown's battle room while its menu does not show, or while the page
// presses keys of its own or takes pictures of the places (#257, #273). A made-up emulator stands for EmulatorJS.
import { describe, expect, it, vi } from 'vitest'

import { type InputGame, roomInput } from './room-input'

const button = (pressed: boolean) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })
/** A pad with its first button held and a stick pushed, and an empty place beside it. */
const PADS = [
  {
    id: 'pad',
    index: 0,
    connected: true,
    mapping: 'standard',
    buttons: [button(true), button(false)],
    axes: [0.8, -1],
  },
  null,
]
/** The same pad with nothing pressed and its sticks at rest. */
const AT_REST = [{ ...PADS[0], buttons: [button(false), button(false)], axes: [0, 0] }, null]

function setup({ gamepad = true } = {}) {
  const now: { hidden: boolean; pressing: boolean; pictures: boolean } = {
    ...{ hidden: false, pressing: false, pictures: false },
  }
  const game: InputGame = { ...(gamepad && { gamepad: { getGamepads: () => PADS } }) }
  const window = new EventTarget()
  const inside = {}
  const place = { contains: (node: unknown) => node === inside }
  const input = roomInput({
    emulator: () => game,
    hidden: () => now.hidden,
    progress: () => ({
      ...(now.pressing && { pressing: true }),
      ...(now.pictures && { pictures: true }),
    }),
    place,
    window,
  })
  input.look()
  /** A press of `type` at `target`; whether the game never gets it. */
  const stopped = (type: string, target: unknown = inside) => {
    const event = new Event(type, { cancelable: true })
    Object.defineProperty(event, 'target', { value: target })
    const stop = vi.spyOn(event, 'stopPropagation')
    window.dispatchEvent(event)
    return stop.mock.calls.length > 0 && event.defaultPrevented
  }
  return { now, game, input, stopped }
}

describe('the game’s gamepads', () => {
  // EmulatorJS sends a button's release as it sees the button up. A pad that is gone sends none.
  it('keep their place with nothing pressed while the menu is hidden, and come back after', () => {
    const { now, game } = setup()
    expect(game.gamepad?.getGamepads()).toBe(PADS)
    now.hidden = true
    expect(game.gamepad?.getGamepads()).toEqual(AT_REST)
    now.hidden = false
    expect(game.gamepad?.getGamepads()).toBe(PADS)
  })

  it('are at rest while the page presses keys', () => {
    const { now, game } = setup()
    now.pressing = true
    expect(game.gamepad?.getGamepads()).toEqual(AT_REST)
  })

  // Scene: the player holds A on the pad while the game takes pictures of the places (#273).
  it('are at rest during the picture walk', () => {
    const { now, game } = setup()
    now.pictures = true
    expect(game.gamepad?.getGamepads()).toEqual(AT_REST)
    now.pictures = false
    expect(game.gamepad?.getGamepads()).toBe(PADS)
  })

  it('are wrapped once over many looks', () => {
    const { game, input } = setup()
    const read = () => Object.entries(game.gamepad ?? {})[0]?.[1] as unknown
    const wrapped = read()
    input.look()
    expect(read()).toBe(wrapped)
  })

  it('pass an emulator without a gamepad', () => {
    expect(() => setup({ gamepad: false })).not.toThrow()
  })
})

describe('a key or a tap on the game while the page presses keys', () => {
  it.each(['keydown', 'mousedown', 'pointerdown', 'touchstart'])('stops a %s', (type) => {
    const { now, stopped } = setup()
    expect(stopped(type)).toBe(false)
    now.pressing = true
    expect(stopped(type)).toBe(true)
    expect(stopped(type, {})).toBe(false)
  })

  it.each(['keydown', 'mousedown', 'pointerdown', 'touchstart'])(
    'stops a %s during the picture walk, and outside the game leaves it',
    (type) => {
      const { now, stopped } = setup()
      now.pictures = true
      expect(stopped(type)).toBe(true)
      expect(stopped(type, {})).toBe(false)
    },
  )
})

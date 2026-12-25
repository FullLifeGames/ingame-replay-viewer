// What reaches Black 2 in Showdown's battle room while its menu does not show, or while the page
// presses keys of its own (#257). A made-up emulator stands for EmulatorJS.
import { describe, expect, it, vi } from 'vitest'

import { type InputGame, roomInput } from './room-input'

const PADS = [{ index: 0 }]

function setup({ gamepad = true } = {}) {
  const now: { hidden: boolean; phase: 'menu' | 'playing'; pressing: boolean } = {
    hidden: false,
    phase: 'menu',
    pressing: false,
  }
  const sent: [number, number, number][] = []
  const game: InputGame = {
    ...(gamepad && { gamepad: { getGamepads: () => PADS } }),
    gameManager: {
      simulateInput: (...input) => void sent.push(input),
    },
  }
  const window = new EventTarget()
  const inside = {}
  const place = { contains: (node: unknown) => node === inside }
  const input = roomInput({
    emulator: () => game,
    hidden: () => now.hidden,
    progress: () => ({ phase: now.phase, ...(now.pressing && { pressing: true }) }),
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
  return { now, sent, game, input, stopped }
}

const released = Array.from({ length: 16 }, (_, button) => [0, button, 0])

describe('the game’s gamepads', () => {
  it('are none for the emulator while the menu is hidden, and come back after', () => {
    const { now, game } = setup()
    expect(game.gamepad?.getGamepads()).toBe(PADS)
    now.hidden = true
    expect(game.gamepad?.getGamepads()).toEqual([])
    now.hidden = false
    expect(game.gamepad?.getGamepads()).toBe(PADS)
  })

  it('are none while the page presses keys', () => {
    const { now, game } = setup()
    now.pressing = true
    expect(game.gamepad?.getGamepads()).toEqual([])
  })

  it('are wrapped once over many looks', () => {
    const { game, input } = setup()
    const read = () => Object.entries(game.gamepad ?? {})[0]?.[1] as unknown
    const wrapped = read()
    input.look()
    expect(read()).toBe(wrapped)
  })

  it('let go of a held button at the game’s menu, once', () => {
    const { now, sent, input } = setup()
    now.hidden = true
    input.look()
    input.look()
    expect(sent).toEqual(released)
    now.hidden = false
    input.look()
    now.hidden = true
    input.look()
    expect(sent).toHaveLength(32)
  })

  // Scene: the page's own keys are down during a turn; a release would end one too soon.
  it('send nothing away from the menu', () => {
    const { now, sent, input } = setup()
    Object.assign(now, { hidden: true, phase: 'playing' })
    input.look()
    expect(sent).toEqual([])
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
})

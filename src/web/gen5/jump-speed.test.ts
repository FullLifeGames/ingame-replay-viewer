// The emulator's speed around a jump (#242): no limit under the cover, and afterwards the menu's own
// fast-forward and ratio. The stand-in does with `ff-ratio` what EmulatorJS 4.2.3 does: it sets the
// ratio, and 10 ms later turns the fast-forward on when its own menu says so.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setSpeed } from './jump-speed'

/** EmulatorJS with its menu at `menu`; `core` is what the core was told last. */
function emulator(menu: { fastForward?: boolean; ratio?: string }) {
  const core = { ratio: Number(menu.ratio ?? '3.0'), on: menu.fastForward === true ? 1 : 0 }
  const gameManager = {
    setFastForwardRatio: (ratio: number) => {
      core.ratio = ratio
    },
    toggleFastForward: (active: number) => {
      core.on = active
    },
  }
  const game = {
    isFastForward: menu.fastForward === true,
    ratio: menu.ratio,
    gameManager,
    getSettingValue(id: string): string | null {
      return id === 'ff-ratio' ? (this.ratio ?? null) : null
    },
    handleSpecialOptions(option: string, value: string): void {
      if (option !== 'ff-ratio') return
      if (this.isFastForward) this.gameManager.toggleFastForward(0)
      this.gameManager.setFastForwardRatio(value === 'unlimited' ? 0 : parseFloat(value))
      setTimeout(() => {
        if (this.isFastForward) this.gameManager.toggleFastForward(1)
      }, 10)
    },
  }
  return { game, core }
}

/** A jump from start to end, past EmulatorJS's 10 ms. */
function jump(game: ReturnType<typeof emulator>['game']): void {
  setSpeed(game, true)
  setSpeed(game, false)
  vi.advanceTimersByTime(20)
}

describe('setSpeed', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs without a limit while open', () => {
    const { game, core } = emulator({})
    setSpeed(game, true)
    expect(core).toEqual({ ratio: 0, on: 1 })
  })

  it('leaves the menu’s fast-forward on at its ratio after a jump', () => {
    const { game, core } = emulator({ fastForward: true, ratio: '3.0' })
    jump(game)
    expect(core).toEqual({ ratio: 3, on: 1 })
  })

  it('leaves it off when the menu has it off, at the ratio of the menu', () => {
    const { game, core } = emulator({ ratio: '5.0' })
    jump(game)
    expect(core).toEqual({ ratio: 5, on: 0 })
  })

  it('takes 3.0 where the menu names no ratio', () => {
    const { game, core } = emulator({})
    jump(game)
    expect(core).toEqual({ ratio: 3, on: 0 })
  })

  it('takes a ratio changed during the jump, unlimited too', () => {
    const { game, core } = emulator({ fastForward: true, ratio: '3.0' })
    setSpeed(game, true)
    game.ratio = 'unlimited'
    setSpeed(game, false)
    vi.advanceTimersByTime(20)
    expect(core).toEqual({ ratio: 0, on: 1 })
  })

  // A newer jump within EmulatorJS's 10 ms: the late toggle finds no limit all the same.
  it('stays without a limit when a new jump follows at once', () => {
    const { game, core } = emulator({ fastForward: true, ratio: '3.0' })
    setSpeed(game, false)
    setSpeed(game, true)
    vi.advanceTimersByTime(20)
    expect(core).toEqual({ ratio: 0, on: 1 })
  })

  it('does nothing before the game runs', () => {
    setSpeed(undefined, true)
    setSpeed({}, false)
  })
})

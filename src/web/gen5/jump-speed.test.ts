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

/** The calls to the core, in their order. */
function recorded(game: ReturnType<typeof emulator>['game']): string[] {
  const calls: string[] = []
  game.gameManager = {
    setFastForwardRatio: (ratio) => calls.push(`ratio ${String(ratio)}`),
    toggleFastForward: (active) => calls.push(`toggle ${String(active)}`),
  }
  return calls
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

  // EmulatorJS's own handler switches it off around a change of ratio, so the cover does too.
  it('switches the menu’s fast-forward off once before it lifts the limit', () => {
    const { game } = emulator({ fastForward: true, ratio: '3.0' })
    const calls = recorded(game)
    setSpeed(game, true)
    expect(calls).toEqual(['toggle 0', 'ratio 0', 'toggle 1'])
    // The cover's repeat.
    setSpeed(game, true)
    expect(calls.slice(3)).toEqual(['ratio 0', 'toggle 1'])
    setSpeed(game, false)
    vi.advanceTimersByTime(20)
    calls.length = 0
    setSpeed(game, true)
    expect(calls).toEqual(['toggle 0', 'ratio 0', 'toggle 1'])
  })

  it('switches nothing off when the menu has no fast-forward', () => {
    const { game } = emulator({})
    const calls = recorded(game)
    setSpeed(game, true)
    expect(calls).toEqual(['ratio 0', 'toggle 1'])
  })

  it('does nothing before the game runs', () => {
    setSpeed(undefined, true)
    setSpeed({}, false)
  })
})

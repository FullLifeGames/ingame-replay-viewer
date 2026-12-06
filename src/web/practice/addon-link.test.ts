import { describe, expect, it } from 'vitest'

import { ADDON_EVENT } from '../addon/page'
import type { Addon } from '../addon/page'
import { ADDON_WAIT_MS, whenAddon } from './addon-link'
import type { AddonWindow } from './addon-link'
import { ADDON_SCRIPT } from './live-names'

const ADDON = { version: 1 } as Addon

/** A window with one timer and the listeners of one event, both run by hand. */
function fakeWindow(addon?: Addon) {
  const listeners = new Set<() => void>()
  const timers = new Map<number, { handler: () => void; ms: number }>()
  let next = 0
  const win: AddonWindow & { irvAddon?: Addon } = {
    ...(addon === undefined ? {} : { irvAddon: addon }),
    addEventListener: (type, listener) => {
      expect(type).toBe(ADDON_EVENT)
      listeners.add(listener)
    },
    removeEventListener: (_type, listener) => {
      listeners.delete(listener)
    },
    setTimeout: (handler, ms) => {
      next += 1
      timers.set(next, { handler, ms })
      return next
    },
    clearTimeout: (timer) => {
      timers.delete(timer)
    },
  }
  const fire = () => {
    for (const listener of [...listeners]) listener()
  }
  const elapse = () => {
    for (const { handler } of [...timers.values()]) handler()
  }
  return { win, listeners, timers, fire, elapse }
}

describe('the add-on for our live page', () => {
  it('finds the add-on before the page’s script', async () => {
    const tab = fakeWindow(ADDON)
    await expect(whenAddon(tab.win)).resolves.toEqual({ addon: ADDON })
    expect(tab.timers.size).toBe(0)
    expect(tab.listeners.size).toBe(0)
  })

  it('finds the add-on after the page’s script', async () => {
    const tab = fakeWindow()
    const found = whenAddon(tab.win)
    tab.fire()
    tab.win.irvAddon = ADDON
    tab.fire()
    await expect(found).resolves.toEqual({ addon: ADDON })
    expect(tab.timers.size).toBe(0)
    expect(tab.listeners.size).toBe(0)
  })

  it('says there is none after 3 s, with the link to install it', async () => {
    const tab = fakeWindow()
    const found = whenAddon(tab.win)
    expect([...tab.timers.values()].map(({ ms }) => ms)).toEqual([ADDON_WAIT_MS])
    expect(ADDON_WAIT_MS).toBe(3000)
    tab.elapse()
    await expect(found).resolves.toEqual({ install: ADDON_SCRIPT })
    expect(tab.listeners.size).toBe(0)
  })
})

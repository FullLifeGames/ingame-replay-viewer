// What the page's hook says of the core (#266): the figures line names the core that runs, and none
// before the page has one.
import { expect, it } from 'vitest'

import type { RunningCore } from '../../gen5/unpacker'
import { frameMeter } from '../../gen5/frame-meter'
import { type PageParts, pageHook } from './page-hook'

function hookWith(core: RunningCore | undefined, threads = false) {
  const parts: Partial<PageParts> = {
    manager: () => undefined,
    settings: { threads, vsync: false, core: 'own' },
    core: () => core,
    pacing: { capped: true, vsync: false },
    calibration: () => undefined,
    seen: () => ({
      speed: frameMeter().read(0),
      canvas: undefined,
      shown: undefined,
      window: { width: 640, height: 700 },
      pixelRatio: 1,
      graphics: 'card',
      cores: 6,
    }),
    layout: () => 'top',
  }
  return pageHook(parts as PageParts)
}

it.each([
  [{ kind: 'plain', builder: 'own' }, '; plain core, our own build; '],
  [{ kind: 'plain', builder: 'emulatorjs' }, '; plain core, EmulatorJS build; '],
  [{ kind: 'legacy', builder: 'emulatorjs' }, '; legacy core, EmulatorJS build; '],
] as const)('names the core that runs, %o', (core, words) => {
  expect(hookWith(core).figures()).toContain(words)
  expect(hookWith(core).core()).toBe(core.kind)
})

// Scene: the player copies the line while the core loads, or after the page got none.
it('names no build before the core arrived', () => {
  const line = hookWith(undefined).figures()
  expect(line).toContain('; no core yet; ')
  expect(line).not.toContain('build')
})

it('gives the core of the address before one runs', () => {
  expect(hookWith(undefined).core()).toBe('plain')
  expect(hookWith(undefined, true).core()).toBe('thread')
})

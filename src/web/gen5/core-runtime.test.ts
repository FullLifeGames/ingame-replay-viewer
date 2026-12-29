// The calls the page adds to the core's Module (#72, #266).
import { afterEach, expect, it, vi } from 'vitest'

import { wrapRuntime } from './core-runtime'

afterEach(() => vi.unstubAllGlobals())

type Options = Record<string, unknown> & {
  preMainLoop: () => boolean
  postMainLoop: () => void
}

/** The Module's options as the core's factory gets them from EmulatorJS's own. */
function built(meter: Parameters<typeof wrapRuntime>[1], hook: () => boolean) {
  const window: { EJS_Runtime?: (options: object) => unknown } = {}
  vi.stubGlobal('window', window)
  wrapRuntime(hook, meter)
  let got: Options | undefined
  window.EJS_Runtime = (options) => (got = options as Options)
  window.EJS_Runtime({ canvas: 'its canvas' })
  if (got === undefined) throw new Error('the factory got no options')
  return got
}

it('hands the factory both calls and keeps EmulatorJS’s own options', () => {
  const heard: string[] = []
  const meter = {
    before: () => heard.push('before'),
    hooked: () => heard.push('hooked'),
    after: () => heard.push('after'),
  }
  const options = built(meter, () => heard.push('hook') > 0)
  expect(options.canvas).toBe('its canvas')
  expect(options.preMainLoop()).toBe(true)
  options.postMainLoop()
  expect(heard).toEqual(['before', 'hook', 'hooked', 'after'])
})

it('runs on where the meter throws', () => {
  const fail = () => {
    throw new Error('the meter broke')
  }
  const hook = vi.fn(() => true)
  const options = built({ before: fail, hooked: fail, after: fail }, hook)
  expect(options.preMainLoop()).toBe(true)
  expect(hook).toHaveBeenCalledOnce()
  expect(() => {
    options.postMainLoop()
  }).not.toThrow()
})

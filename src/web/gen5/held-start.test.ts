import { describe, expect, it } from 'vitest'

import { heldStart, type StartControls } from './held-start'

/** A page at the pick of the dump: its controls, its dump field and what ran, in order. */
function setup({ loaded = true, right = true, starts = true } = {}) {
  const log: string[] = []
  const field = { disabled: false, value: 'picked' }
  const controls: StartControls = {
    hold: (held) => log.push(held ? 'hold' : 'free'),
    settled: () => {
      log.push(`wait, field ${field.disabled ? 'off' : 'on'}`)
      return Promise.resolve(loaded)
    },
  }
  const run = () =>
    heldStart(
      controls,
      field,
      () => {
        log.push('check')
        return Promise.resolve(right)
      },
      () => {
        log.push('start')
        return Promise.resolve(starts)
      },
    )
  return { log, field, run }
}

// Scene: the visitor picks the dump, perhaps while a link is still on its way (#220).
describe('heldStart', () => {
  it('holds the controls and the dump field before it waits, and keeps them held', async () => {
    const { log, field, run } = setup()
    await run()
    expect(log).toEqual(['hold', 'wait, field off', 'check', 'start'])
    expect(field).toEqual({ disabled: true, value: 'picked' })
  })

  it('starts nothing when the load fails while the dump waits, and clears the field', async () => {
    const { log, field, run } = setup({ loaded: false })
    await run()
    expect(log).toEqual(['hold', 'wait, field off', 'check', 'free'])
    expect(field).toEqual({ disabled: false, value: '' })
  })

  // The wait is taken at the pick, so a load that ends while the dump is read still counts.
  it('frees the page for a wrong dump without waiting for the load', async () => {
    const field = { disabled: false, value: 'picked' }
    const never = new Promise<boolean>(() => undefined)
    await heldStart(
      { hold: () => undefined, settled: () => never },
      field,
      () => Promise.resolve(false),
      () => Promise.resolve(true),
    )
    expect(field).toEqual({ disabled: false, value: '' })
  })

  // A field that keeps its value fires no change for the same file again (#242).
  it('frees the page and clears the field when the start fails or throws', async () => {
    const failed = setup({ starts: false })
    await failed.run()
    expect([failed.log.at(-1), failed.field]).toEqual(['free', { disabled: false, value: '' }])
    const thrown = setup()
    const run = heldStart(
      { hold: () => undefined, settled: () => Promise.resolve(true) },
      thrown.field,
      () => Promise.resolve(true),
      () => Promise.reject(new Error('no memory')),
    )
    await expect(run).rejects.toThrow('no memory')
    expect(thrown.field).toEqual({ disabled: false, value: '' })
  })
})

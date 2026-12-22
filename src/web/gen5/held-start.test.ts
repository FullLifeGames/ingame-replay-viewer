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
    expect(log).toEqual(['hold', 'check', 'wait, field off', 'start'])
    expect(field).toEqual({ disabled: true, value: 'picked' })
  })

  it('starts nothing when the load fails while the dump waits, and clears the field', async () => {
    const { log, field, run } = setup({ loaded: false })
    await run()
    expect(log).toEqual(['hold', 'check', 'wait, field off', 'free'])
    expect(field).toEqual({ disabled: false, value: '' })
  })

  it('frees the page for a wrong dump without waiting for a load', async () => {
    const { log, field, run } = setup({ right: false })
    await run()
    expect(log).toEqual(['hold', 'check', 'free'])
    expect(field.disabled).toBe(false)
  })

  it('frees the page when the start fails or throws', async () => {
    const failed = setup({ starts: false })
    await failed.run()
    expect([failed.log.at(-1), failed.field.disabled]).toEqual(['free', false])
    const thrown = setup()
    const run = heldStart(
      { hold: () => undefined, settled: () => Promise.resolve(true) },
      thrown.field,
      () => Promise.resolve(true),
      () => Promise.reject(new Error('no memory')),
    )
    await expect(run).rejects.toThrow('no memory')
    expect(thrown.field.disabled).toBe(false)
  })
})

import { describe, expect, it } from 'vitest'

import type { SlotDescription } from '../../patch/slot'
import { startMessage } from './messages'
import { createShared } from './protocol'

const built = { module: {} as WebAssembly.Module, slot: { capacity: 100 } as SlotDescription }
const glue = 'http://host/wasm/irv-emerald.js'

describe('the start message of a run (#193)', () => {
  // Scene: a live battle's page made its channel before the run began.
  it('hands the live channel to the worker among the buffers', () => {
    const live = new SharedArrayBuffer(64)
    const buffers = createShared(1024)
    const message = startMessage(
      built,
      { id: 'live', stream: new Uint8Array([1]), live },
      buffers,
      glue,
    )
    expect(message.buffers.live).toBe(live)
    expect(message.buffers.control).toBe(buffers.control)
    expect(message.glueUrl).toBe(glue)
    expect(message.stream).toEqual(new Uint8Array([1]))
  })

  it('gives a replay no live channel', () => {
    const buffers = createShared(1024)
    const message = startMessage(built, { id: 'r', stream: new Uint8Array() }, buffers, glue)
    expect('live' in message.buffers).toBe(false)
  })
})

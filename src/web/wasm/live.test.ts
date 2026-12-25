import { describe, expect, it } from 'vitest'

import header from '../../../rom/gen3/include/replay_live.h?raw'
import { closeMenu, readLive, readLiveLayout } from './live.ts'

const FIELDS = ['MENU', 'CLOSE', 'STATE', 'END', 'SLOT', 'GIMMICK', 'TARGET']
  .map((name, i) => `#define REPLAY_LIVE_OFFSET_${name} ${String(i)}\n`)
  .join('')
const STATES = ['IDLE', 'OPEN', 'ENDED']
  .map((name, i) => `#define REPLAY_LIVE_STATE_${name} ${String(i)}\n`)
  .join('')
const ENDS = ['NONE', 'MOVE', 'SWITCH', 'BAG', 'RUN', 'CLOSED', 'BACK']
  .map((name, i) => `#define REPLAY_LIVE_END_${name} ${String(i)}\n`)
  .join('')

describe('the layout of the live block', () => {
  it('comes from replay_live.h: the size, the offsets, the states and the ends', () => {
    expect(readLiveLayout(header)).toEqual({
      size: 12,
      offsets: { menu: 0, close: 2, state: 4, end: 5, slot: 6, gimmick: 7, target: 8 },
      states: { idle: 0, open: 1, ended: 2 },
      ends: { none: 0, move: 1, switch: 2, bag: 3, run: 4, closed: 5, back: 6 },
    })
  })

  it('refuses a define that is missing or no plain number', () => {
    const text = `${FIELDS}${STATES}${ENDS}#define REPLAY_LIVE_SIZE 12\n`
    expect(() => readLiveLayout(text)).not.toThrow()
    expect(() => readLiveLayout(text.replace('#define REPLAY_LIVE_SIZE 12\n', ''))).toThrow(
      'replay_live.h: REPLAY_LIVE_SIZE missing',
    )
    expect(() => readLiveLayout(text.replace('END_RUN 4', 'END_RUN (2 * 2)'))).toThrow(
      'replay_live.h: REPLAY_LIVE_END_RUN is "(2 * 2)", not a plain number',
    )
  })
})

describe('reading and closing', () => {
  const layout = readLiveLayout(header)

  it('reads each field at its offset, little-endian, at the address it gets', () => {
    const memory = new Uint8Array(64)
    const view = new DataView(memory.buffer, 16)
    view.setUint16(layout.offsets.menu, 300, true)
    view.setUint16(layout.offsets.close, 299, true)
    view.setUint8(layout.offsets.state, layout.states.ended)
    view.setUint8(layout.offsets.end, layout.ends.move)
    view.setUint8(layout.offsets.slot, 3)
    view.setUint8(layout.offsets.gimmick, 1)
    view.setUint8(layout.offsets.target, 3)
    expect(readLive(memory.subarray(8), 8, layout)).toEqual({
      menu: 300,
      close: 299,
      state: 'ended',
      end: 'move',
      slot: 3,
      gimmick: true,
      target: 3,
    })
  })

  it('reads the end of a menu that B left for the first Pokémon (#251)', () => {
    const memory = new Uint8Array(12)
    memory[layout.offsets.state] = layout.states.ended
    memory[layout.offsets.end] = layout.ends.back
    expect(readLive(memory, 0, layout)).toMatchObject({ state: 'ended', end: 'back', target: 0 })
  })

  it('reads a state or an end the layout does not name as a fault', () => {
    const memory = new Uint8Array(16)
    memory[layout.offsets.state] = 9
    expect(() => readLive(memory, 0, layout)).toThrow('live block: state 9 is no state')
  })

  it('writes the close word into the close field alone', () => {
    const memory = new Uint8Array(32)
    closeMenu(memory, 8, layout, 0x0102)
    expect(Array.from(memory.subarray(8, 16))).toEqual([0, 0, 2, 1, 0, 0, 0, 0])
  })
})

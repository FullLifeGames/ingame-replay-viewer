import { describe, expect, it } from 'vitest'

import { KEY } from '../wasm/keys'
import { HOLD_FRAMES, KEY_TABLE, keyHolder } from './keys'

describe('the keys of the Emerald page (#193)', () => {
  it('maps X to A and Z to B, as mGBA does', () => {
    const holder = keyHolder()
    expect(holder.press('KeyX', 10)).toBe(true)
    expect(holder.bits(10)).toBe(KEY.A)
    holder.lift('KeyX')
    holder.press('KeyZ', 100)
    expect(holder.bits(100)).toBe(KEY.B)
  })

  // Scene: the player taps a key faster than a frame; the page sees the down and the up at the
  // same game frame.
  it('holds a key that went down and up inside one frame for the frames the hold names', () => {
    const holder = keyHolder()
    holder.press('KeyX', 20)
    holder.lift('KeyX')
    expect(holder.bits(20)).toBe(KEY.A)
    expect(holder.bits(20 + HOLD_FRAMES - 1)).toBe(KEY.A)
    expect(holder.bits(20 + HOLD_FRAMES)).toBe(0)
    // Once let go, the key stays low.
    expect(holder.bits(20 + 1)).toBe(0)
  })

  it('holds a key that stays down for as long as it stays down', () => {
    const holder = keyHolder()
    holder.press('ArrowUp', 5)
    expect(holder.bits(500)).toBe(KEY.UP)
    // A key held longer than the hold lets go at once.
    holder.lift('ArrowUp')
    expect(holder.bits(500)).toBe(0)
  })

  it('holds two keys at once and lets each go on its own', () => {
    const holder = keyHolder()
    holder.press('ArrowRight', 0)
    holder.press('Enter', 0)
    expect(holder.bits(1)).toBe(KEY.RIGHT | KEY.START)
    holder.lift('Enter')
    expect(holder.bits(HOLD_FRAMES)).toBe(KEY.RIGHT)
  })

  it('maps the four arrows, Enter to START and Backspace to SELECT', () => {
    const holder = keyHolder()
    const codes = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Backspace']
    for (const code of codes) expect(holder.press(code, 0)).toBe(true)
    expect(holder.bits(0)).toBe(KEY.UP | KEY.DOWN | KEY.LEFT | KEY.RIGHT | KEY.START | KEY.SELECT)
  })

  // Scene: the game's move menu says "L MOVE INFO"; KeyC sits beside X and Z on every layout's
  // physical row, and no browser shortcut uses it without Ctrl.
  it('maps C to L, which shows what a move does', () => {
    const holder = keyHolder()
    expect(holder.press('KeyC', 0)).toBe(true)
    expect(holder.bits(0)).toBe(KEY.L)
    expect(KEY_TABLE.find((row) => row.code === 'KeyC')?.does).toBe(
      'In the move menu, shows what a move does.',
    )
  })

  // Scene: Gen 8's Random Battle brings Dynamax to the page (#259).
  it('says what Enter switches in the move menu, and in a double’s action menu', () => {
    expect(KEY_TABLE.find((row) => row.code === 'Enter')?.does).toBe(
      'In the move menu, switches Mega Evolution, a Z-Move, Dynamax or Terastallization on or off. In a double’s action menu, switches between HP bars and numbers.',
    )
  })

  it('does not map Space, so the page has no pause key', () => {
    const holder = keyHolder()
    expect(holder.press('Space', 0)).toBe(false)
    expect(holder.bits(0)).toBe(0)
  })

  it('lets every key go at once, as when the window loses its focus', () => {
    const holder = keyHolder()
    holder.press('KeyX', 0)
    holder.press('ArrowUp', 0)
    holder.reset()
    expect(holder.bits(0)).toBe(0)
  })

  it('draws a table row for each key it reads, and no other', () => {
    expect(KEY_TABLE.map((row) => row.code).sort()).toEqual(
      [
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'Backspace',
        'Enter',
        'KeyC',
        'KeyX',
        'KeyZ',
      ].sort(),
    )
    const holder = keyHolder()
    for (const row of KEY_TABLE) {
      expect(holder.press(row.code, 0)).toBe(true)
      expect(holder.bits(0) & KEY[row.key]).toBe(KEY[row.key])
    }
  })

  it('knows the keys it reads without pressing one', () => {
    const holder = keyHolder()
    expect(holder.knows('KeyX')).toBe(true)
    expect(holder.knows('Tab')).toBe(false)
    expect(holder.bits(0)).toBe(0)
  })
})

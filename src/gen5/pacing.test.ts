import { describe, expect, it } from 'vitest'

import { emulatorOptions, pageSettings, runnableSettings, switchedQuery } from './pacing'

describe('pageSettings', () => {
  it('runs the plain core with vsync off when the address asks for nothing', () => {
    expect(pageSettings('')).toEqual({ threads: false, vsync: false })
  })

  it('reads ?threads=1 and ?vsync=1 from the address', () => {
    expect(pageSettings('?threads=1')).toEqual({ threads: true, vsync: false })
    expect(pageSettings('?vsync=1&threads=1')).toEqual({ threads: true, vsync: true })
    expect(pageSettings('?vsync=0&threads=yes')).toEqual({ threads: false, vsync: false })
  })
})

describe('runnableSettings', () => {
  const asked = pageSettings('?threads=1&vsync=1')

  it('keeps what the address asks for on a secure context', () => {
    expect(runnableSettings(asked, true)).toEqual({ threads: true, vsync: true })
  })

  // Scene: the page over plain HTTP gets no SharedArrayBuffer, on which the thread core runs.
  it('runs the plain core without a secure context, and keeps the rest', () => {
    expect(runnableSettings(asked, false)).toEqual({ threads: false, vsync: true })
  })
})

describe('emulatorOptions', () => {
  // EmulatorJS's own default is "enabled": the main loop waits for requestAnimationFrame.
  it("turns EmulatorJS's vsync setting off, so a frame never waits for the display", () => {
    expect(emulatorOptions({ threads: false, vsync: false })).toMatchObject({ vsync: 'disabled' })
  })

  it('leaves EmulatorJS at its own vsync with ?vsync=1', () => {
    expect(emulatorOptions({ threads: true, vsync: true })).not.toHaveProperty('vsync')
  })

  // Scene: the player taps a move on the lower screen (#175). melonDS's own default, Mouse, moves a
  // cursor by the mouse's moves; Touch takes the point under the pointer.
  it("touches the lower screen at the pointer's point", () => {
    expect(emulatorOptions({ threads: false, vsync: false })).toMatchObject({
      melonds_touch_mode: 'Touch',
    })
    expect(emulatorOptions({ threads: true, vsync: true })).toMatchObject({
      melonds_touch_mode: 'Touch',
    })
  })

  // Scene: the player taps FIGHT, then a move (#175, #177). EmulatorJS locks the pointer on the
  // first click, and the core then moves the pointer by the mouse's moves, so the second tap
  // misses.
  it('keeps the pointer unlocked, so every tap lands where it points', () => {
    expect(emulatorOptions({ threads: false, vsync: false })).toEqual({
      vsync: 'disabled',
      melonds_touch_mode: 'Touch',
      lockMouse: 'disabled',
    })
    expect(emulatorOptions({ threads: true, vsync: true })).toEqual({
      melonds_touch_mode: 'Touch',
      lockMouse: 'disabled',
    })
  })
})

describe('switchedQuery', () => {
  it('adds a switch that is off and keeps the other', () => {
    expect(switchedQuery('', 'threads')).toBe('?threads=1')
    expect(switchedQuery('?vsync=1', 'threads')).toBe('?vsync=1&threads=1')
  })

  it('drops a switch that is on', () => {
    expect(switchedQuery('?threads=1', 'threads')).toBe('')
    expect(switchedQuery('?threads=1&vsync=1', 'vsync')).toBe('?threads=1')
  })
})

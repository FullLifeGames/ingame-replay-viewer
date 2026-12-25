import { describe, expect, it } from 'vitest'

import { showdownSound } from './room-sound'

/** Showdown's page with its sound object and the player's setting, `mute`, which may be unset. */
function client(mute?: boolean) {
  const prefs = { mute }
  const sound = {
    muted: mute ?? false,
    calls: 0,
    setMute(muted: boolean) {
      this.calls += 1
      this.muted = muted
    },
  }
  const win: Record<string, unknown> = {
    BattleSound: sound,
    Dex: { prefs: (name: 'mute') => prefs[name] },
  }
  return { win, sound, prefs }
}

describe("Showdown's sound while the game shows", () => {
  it.each([undefined, false])('is off, and back after (setting %s)', (mute) => {
    const { win, sound } = client(mute)
    const own = showdownSound(win)
    own.hush()
    own.hush()
    expect([sound.muted, sound.calls]).toEqual([true, 1])
    own.restore()
    expect(sound.muted).toBe(false)
  })

  it('stays off after for a player who had it off', () => {
    const { win, sound } = client(true)
    const own = showdownSound(win)
    own.hush()
    own.restore()
    expect([sound.muted, sound.calls]).toEqual([true, 0])
  })

  // Scene: the player turns the sound off or on in Showdown's options while the game shows.
  it('takes the setting as the player left it meanwhile', () => {
    const off = client(false)
    const first = showdownSound(off.win)
    first.hush()
    off.prefs.mute = true
    off.sound.setMute(true)
    first.restore()
    expect(off.sound.muted).toBe(true)

    const on = client(true)
    const second = showdownSound(on.win)
    second.hush()
    on.prefs.mute = false
    on.sound.setMute(false)
    second.hush()
    expect(on.sound.muted).toBe(true)
    second.restore()
    expect(on.sound.muted).toBe(false)
  })

  it('changes nothing without a hush before', () => {
    const { win, sound } = client(false)
    showdownSound(win).restore()
    expect(sound.calls).toBe(0)
  })

  it('leaves a client without these names alone', () => {
    for (const win of [{}, { BattleSound: {} }, { BattleSound: { muted: false } }]) {
      const own = showdownSound(win)
      expect(() => {
        own.hush()
        own.restore()
      }).not.toThrow()
    }
    const { win, sound } = client(false)
    delete win.Dex
    const own = showdownSound(win)
    own.hush()
    own.restore()
    expect(sound.muted).toBe(false)
  })
})

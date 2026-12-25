import { describe, expect, it } from 'vitest'

import { gameSound, type SoundGame } from '../gen5/jump-sound'
import { roomSilence } from './room-silence'

/** A game with one sound source at half volume, and the room's rule over it. */
function room() {
  const gain = { value: 0.5 }
  const sources: Record<string, { gain: { gain: { value: number } } }> = { 1: { gain: { gain } } }
  const game: SoundGame = { gameManager: { Module: { AL: { currentCtx: { sources } } } } }
  const sound = gameSound(() => game)
  // The cover of a jump or a catch-up hushes the same game on its own (cover.ts).
  const cover = gameSound(() => game)
  return { gain, sources, cover, silence: roomSilence(sound) }
}

describe('the game’s sound in the battle room', () => {
  it('goes off and back at the player’s button, which says what it did', () => {
    const { gain, silence } = room()
    expect(silence.toggle()).toBe(true)
    expect(gain.value).toBe(0)
    expect(silence.toggle()).toBe(false)
    expect(gain.value).toBe(0.5)
  })

  it('is off while the frame is out of sight, and on again in sight', () => {
    const { gain, silence } = room()
    silence.away(true)
    expect(gain.value).toBe(0)
    silence.away(true)
    silence.away(false)
    expect(gain.value).toBe(0.5)
  })

  // Scene: the player turns the sound off, goes to the chat of another room and comes back.
  it('stays off after the frame was out of sight, if the player turned it off', () => {
    const { gain, silence } = room()
    silence.toggle()
    silence.away(true)
    silence.away(false)
    expect(gain.value).toBe(0)
    silence.toggle()
    expect(gain.value).toBe(0.5)
  })

  it('stays off out of sight when the player turns it on there, and comes with the frame', () => {
    const { gain, silence } = room()
    silence.toggle()
    silence.away(true)
    silence.toggle()
    expect(gain.value).toBe(0)
    silence.away(false)
    expect(gain.value).toBe(0.5)
  })

  it('silences a sound that the game starts after the button', () => {
    const { sources, silence } = room()
    silence.toggle()
    const late = { value: 1 }
    sources[2] = { gain: { gain: late } }
    silence.look()
    expect(late.value).toBe(0)
    silence.toggle()
    // It gets the volume of the sources from before (jump-sound.ts).
    expect(late.value).toBe(0.5)
  })

  it('leaves the game’s sound alone while there is no reason for silence', () => {
    const { gain, silence } = room()
    silence.look()
    silence.away(false)
    expect(gain.value).toBe(0.5)
  })

  it('keeps the player’s choice over a jump that began before the button', () => {
    const { gain, cover, silence } = room()
    cover.hush()
    silence.toggle()
    cover.restore()
    silence.look()
    expect(gain.value).toBe(0)
    silence.toggle()
    expect(gain.value).toBe(0.5)
  })

  it('keeps the player’s choice over a jump that began after the button', () => {
    const { gain, cover, silence } = room()
    silence.toggle()
    cover.hush()
    cover.restore()
    silence.look()
    expect(gain.value).toBe(0)
    silence.toggle()
    expect(gain.value).toBe(0.5)
  })
})

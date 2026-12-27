// The game's sound while a jump is on its way (#223): silent, then back to the visitor's volume.
import { describe, expect, it } from 'vitest'

import { gameSound, sharedSound, type SoundGame } from './jump-sound'

const source = (value: number) => ({ gain: { gain: { value } } })
const gameOf = (
  sources: Record<string, ReturnType<typeof source>>,
  more: Partial<SoundGame> = {},
) => ({ gameManager: { Module: { AL: { currentCtx: { sources } } } }, ...more }) as SoundGame

describe('gameSound', () => {
  it('silences each source and gives each its gain back', () => {
    const sources = { a: source(0.5), b: source(1) }
    const sound = gameSound(() => gameOf(sources))
    sound.hush()
    expect([sources.a.gain.gain.value, sources.b.gain.gain.value]).toEqual([0, 0])
    sound.restore()
    expect([sources.a.gain.gain.value, sources.b.gain.gain.value]).toEqual([0.5, 1])
  })

  // Scene: the game starts under the cover, so its sources appear after the first silencing.
  it('silences a source that comes later, and gives it its own gain back', () => {
    const sources: Record<string, ReturnType<typeof source>> = {}
    const sound = gameSound(() => gameOf(sources))
    sound.hush()
    sources.a = source(1)
    sound.hush()
    sound.hush()
    expect(sources.a.gain.gain.value).toBe(0)
    sound.restore()
    expect(sources.a.gain.gain.value).toBe(1)
  })

  // A load brings a new source, at full gain, while the old one is silent.
  it('gives a source first seen under the cover the gain of one from before', () => {
    const a = source(0.3)
    const sources: Record<string, ReturnType<typeof source>> = { a }
    const sound = gameSound(() => gameOf(sources))
    sound.hush()
    sources.b = source(1)
    sound.hush()
    sound.hush()
    expect(sources.b.gain.gain.value).toBe(0)
    sound.restore()
    expect([a.gain.gain.value, sources.b.gain.gain.value]).toEqual([0.3, 0.3])
  })

  it('knows the gain from a jump before when the old source is gone', () => {
    const sources: Record<string, ReturnType<typeof source>> = { a: source(0.3) }
    const sound = gameSound(() => gameOf(sources))
    sound.hush()
    sound.restore()
    delete sources.a
    sound.hush()
    sources.b = source(1)
    sound.hush()
    sound.restore()
    expect(sources.b.gain.gain.value).toBe(0.3)
  })

  it('takes the volume set since the jump before for a source that was there', () => {
    const a = source(0.3)
    const sources: Record<string, ReturnType<typeof source>> = { a }
    const sound = gameSound(() => gameOf(sources))
    sound.hush()
    sound.restore()
    a.gain.gain.value = 0.6
    sound.hush()
    sources.b = source(1)
    sound.hush()
    sound.restore()
    expect([a.gain.gain.value, sources.b.gain.gain.value]).toEqual([0.6, 0.6])
  })

  it('keeps a new source silent for a visitor who muted the game', () => {
    const sources: Record<string, ReturnType<typeof source>> = { a: source(0) }
    const sound = gameSound(() => gameOf(sources, { muted: true }))
    sound.hush()
    sources.b = source(1)
    sound.hush()
    sound.restore()
    expect(sources.b.gain.gain.value).toBe(0)
  })

  it('leaves the gain that the volume slider set during the jump', () => {
    const sources = { a: source(1) }
    const sound = gameSound(() => gameOf(sources))
    sound.hush()
    sources.a.gain.gain.value = 0.2
    sound.restore()
    expect(sources.a.gain.gain.value).toBe(0.2)
  })

  // EmulatorJS writes the gains itself, and the cover silences them again every 250 ms.
  it('gives the value that the slider set between two silencings', () => {
    const sources = { a: source(0.3) }
    const sound = gameSound(() => gameOf(sources))
    sound.hush()
    sources.a.gain.gain.value = 0.8
    sound.hush()
    sound.hush()
    expect(sources.a.gain.gain.value).toBe(0)
    sound.restore()
    expect(sources.a.gain.gain.value).toBe(0.8)
  })

  it('gives the volume of a game unmuted under the cover, muted at the press', () => {
    const sources = { a: source(0) }
    const game = gameOf(sources, { muted: true })
    const sound = gameSound(() => game)
    sound.hush()
    game.muted = false
    sources.a.gain.gain.value = 0.5
    sound.hush()
    sound.restore()
    expect(sources.a.gain.gain.value).toBe(0.5)
  })

  // Mute and the slider at 0 both set `muted`, so their write of 0 needs no record of its own.
  it('stays silent for a slider at 0 under the cover, after another value', () => {
    const sources = { a: source(0.3) }
    const game = gameOf(sources)
    const sound = gameSound(() => game)
    sound.hush()
    sources.a.gain.gain.value = 0.8
    sound.hush()
    game.muted = true
    sound.hush()
    sound.restore()
    expect(sources.a.gain.gain.value).toBe(0)
  })

  it('stays silent for a visitor who muted the game during the jump', () => {
    const sources = { a: source(0.5) }
    const game = gameOf(sources)
    const sound = gameSound(() => game)
    sound.hush()
    game.muted = true
    sound.restore()
    expect(sources.a.gain.gain.value).toBe(0)
  })

  it('does nothing before the game runs', () => {
    const sound = gameSound(() => undefined)
    sound.hush()
    sound.restore()
  })
})

// Scene: the cover over a game that catches up, and the room's button, each on their own (#260).
describe('sharedSound', () => {
  it('comes back once none holds the game silent', () => {
    const a = source(0.5)
    const soundFor = sharedSound(gameSound(() => gameOf({ a })))
    const [cover, room] = [soundFor(), soundFor()]
    cover.hush()
    room.hush()
    cover.hush()
    room.restore()
    expect(a.gain.gain.value).toBe(0)
    cover.restore()
    expect(a.gain.gain.value).toBe(0.5)
  })

  it('leaves the sound alone when one that held nothing lets go', () => {
    const a = source(0.5)
    const soundFor = sharedSound(gameSound(() => gameOf({ a })))
    const [cover, room] = [soundFor(), soundFor()]
    room.restore()
    cover.hush()
    room.restore()
    expect(a.gain.gain.value).toBe(0)
  })
})

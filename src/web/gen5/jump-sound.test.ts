// The game's sound while a jump is on its way (#223): silent, then back to the visitor's volume.
import { describe, expect, it } from 'vitest'

import { gameSound, type SoundGame } from './jump-sound'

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

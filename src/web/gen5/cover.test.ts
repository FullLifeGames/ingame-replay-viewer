// The cover over the game while a jump is on its way (#223).
import { describe, expect, it } from 'vitest'

import { cover, type CoverPage, PICTURE_MS } from './cover'

/** A page whose picture, clock and frames the spec moves by hand. */
function page() {
  const log: string[] = []
  const frames: (() => void)[] = []
  const pictures: ((picture: Uint8Array) => void)[] = []
  const waits: (() => void)[] = []
  const game = { runs: true }
  const deps: CoverPage = {
    runs: () => game.runs,
    picture: () => new Promise((resolve) => pictures.push(resolve)),
    show: (picture, words) =>
      log.push(picture ? `show ${String(picture[0])}` : `show plain: ${words}`),
    hide: () => log.push('hide'),
    rush: () => log.push('rush'),
    calm: () => log.push('calm'),
    resume: () => log.push('resume'),
    repeat: (_tick, ms) => {
      log.push(`repeat ${String(ms)}`)
      return () => log.push('stop')
    },
    wait: (ms) => {
      expect(ms).toBe(PICTURE_MS)
      return new Promise((resolve) => waits.push(resolve))
    },
    drawn: (then) => frames.push(then),
  }
  const drawn = () => {
    for (const frame of frames.splice(0)) frame()
  }
  return { log, game, pictures, waits, drawn, cover: cover(deps) }
}

const WORDS = 'Going to turn 12'

const only = (log: readonly string[]) => log.filter((line) => /^(show|hide|calm)/.test(line))

describe('cover', () => {
  it('lies over the game with its picture, the game silent and at full speed', async () => {
    const at = page()
    const drawn = at.cover.draw(WORDS)
    expect(at.log).toEqual(['resume', 'rush', 'repeat 250'])
    at.pictures[0]?.(Uint8Array.of(7))
    await drawn
    expect(only(at.log)).toEqual(['show 7'])
  })

  it('is plain when no picture comes in time', async () => {
    const at = page()
    const drawn = at.cover.draw(WORDS)
    at.waits[0]?.()
    await drawn
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`])
  })

  it('goes at the next drawn frame, and the sound comes back with it', async () => {
    const at = page()
    const drawn = at.cover.draw(WORDS)
    at.waits[0]?.()
    await drawn
    at.cover.lift()
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`])
    at.drawn()
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`, 'hide', 'calm'])
    expect(at.log).toContain('stop')
  })

  it('keeps its picture for a newer press, also one before the frame of a lift', async () => {
    const at = page()
    const first = at.cover.draw(WORDS)
    at.pictures[0]?.(Uint8Array.of(1))
    await first
    at.cover.lift()
    await at.cover.draw(WORDS)
    at.drawn()
    expect(only(at.log)).toEqual(['show 1'])
    expect(at.pictures).toHaveLength(1)
  })

  it('shows no picture that comes after it went', async () => {
    const at = page()
    const drawn = at.cover.draw(WORDS)
    at.cover.lift()
    at.drawn()
    at.pictures[0]?.(Uint8Array.of(3))
    await drawn
    expect(only(at.log)).toEqual(['hide', 'calm'])
  })

  // A plain cover is a black box for the whole way, so it says where the game goes.
  it('names a newer turn on a plain cover', async () => {
    const at = page()
    const first = at.cover.draw(WORDS)
    at.waits[0]?.()
    await first
    await at.cover.draw('Going to turn 3')
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`, 'show plain: Going to turn 3'])
  })

  // The emulator's loading bar, and an error of its start, stay in sight.
  it('lies over the game only once the game runs', async () => {
    const at = page()
    at.game.runs = false
    await at.cover.draw(WORDS)
    expect(at.log).toEqual([])
    at.game.runs = true
    at.cover.started()
    at.waits[0]?.()
    await new Promise((resolve) => setTimeout(resolve))
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`])
  })

  it('stays away at the start when the wish went before it', async () => {
    const at = page()
    at.game.runs = false
    await at.cover.draw(WORDS)
    at.cover.lift()
    at.game.runs = true
    at.cover.started()
    expect(at.log).toEqual([])
  })

  it('does nothing on a lift without a cover', () => {
    const at = page()
    at.cover.lift()
    at.drawn()
    expect(at.log).toEqual([])
  })
})

// The cover over the game while a jump is on its way (#223).
import { describe, expect, it } from 'vitest'

import { cover, type CoverPage, DECODE_MS, PICTURE_MS, SAY_MS } from './cover'

/** A page whose picture, clock and frames the spec moves by hand. */
function page() {
  const log: string[] = []
  const frames: (() => void)[] = []
  const pictures: ((picture: Uint8Array) => void)[] = []
  /** The pictures that the browser still decodes, where `game.slow` holds them. */
  const decodes: { done: () => void; fail: () => void }[] = []
  const waits: (() => void)[] = []
  /** The waits for the words of a cover that stays. */
  const longs: (() => void)[] = []
  const game = { runs: true, slow: false }
  const deps: CoverPage<Uint8Array> = {
    runs: () => game.runs,
    picture: () => new Promise((resolve) => pictures.push(resolve)),
    decode: (png) => {
      if (!game.slow) return Promise.resolve(png)
      return new Promise((resolve, reject) => {
        const done = () => {
          resolve(png)
        }
        const fail = () => {
          reject(new Error('no PNG'))
        }
        decodes.push({ done, fail })
      })
    },
    show: (picture, words) =>
      log.push(picture ? `show ${String(picture[0])}${words}` : `show plain: ${words}`),
    say: (words) => log.push(`show words: ${words}`),
    hide: () => log.push('hide'),
    rush: () => log.push('rush'),
    calm: () => log.push('calm'),
    resume: () => log.push('resume'),
    repeat: (_tick, ms) => {
      log.push(`repeat ${String(ms)}`)
      return () => log.push('stop')
    },
    wait: (ms) => {
      expect([PICTURE_MS, DECODE_MS, SAY_MS]).toContain(ms)
      return new Promise((resolve) => (ms === SAY_MS ? longs : waits).push(resolve))
    },
    drawn: (then) => frames.push(then),
  }
  const drawn = () => {
    for (const frame of frames.splice(0)) frame()
  }
  /** The cover has been up for SAY_MS. */
  const stayed = async () => {
    for (const long of longs.splice(0)) long()
    await new Promise((resolve) => setTimeout(resolve))
  }
  return { log, game, pictures, decodes, waits, drawn, stayed, cover: cover(deps) }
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
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`, 'show words: Going to turn 3'])
  })

  // Scene: live play covers the boot, whose picture would be a white screen (#260).
  it('comes up plain when a plain one was asked for before the game ran', () => {
    const at = page()
    at.game.runs = false
    at.cover.blank(WORDS)
    expect(at.log).toEqual([])
    at.game.runs = true
    at.cover.started()
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`])
    expect(at.pictures).toEqual([])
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

// A cover that stands before its picture is painted is a black box for that time (#273).
describe('a picture that the browser still decodes', () => {
  const settled = () => new Promise((resolve) => setTimeout(resolve))

  /** A draw whose picture came and is not decoded yet; `over` once the draw is. */
  const decoding = async () => {
    const at = page()
    at.game.slow = true
    const over = { is: false }
    const drawn = at.cover.draw(WORDS).then(() => {
      over.is = true
    })
    at.pictures[0]?.(Uint8Array.of(7))
    await settled()
    return { ...at, drawn, over, nextFrame: at.drawn }
  }

  it('leaves the game in sight, and the draw waits for it', async () => {
    const at = await decoding()
    expect(only(at.log)).toEqual([])
    expect(at.over.is).toBe(false)
    at.decodes[0]?.done()
    await at.drawn
    expect(only(at.log)).toEqual(['show 7'])
  })

  it('serves a second press as well', async () => {
    const at = await decoding()
    const second = at.cover.draw('Going to turn 3')
    at.decodes[0]?.done()
    await Promise.all([at.drawn, second])
    expect(only(at.log)).toEqual(['show 7'])
    expect(at.pictures).toHaveLength(1)
    await at.stayed()
    expect(only(at.log).at(-1)).toBe('show words: Going to turn 3')
  })

  it('is left when the cover went meanwhile', async () => {
    const at = await decoding()
    at.cover.lift()
    at.nextFrame()
    at.decodes[0]?.done()
    await at.drawn
    expect(only(at.log)).toEqual(['hide', 'calm'])
  })

  it('is left for a plain cover that came meanwhile', async () => {
    const at = await decoding()
    at.cover.blank('Going to turn 3')
    at.decodes[0]?.done()
    await at.drawn
    expect(only(at.log)).toEqual(['show plain: Going to turn 3'])
  })

  it('gives a plain cover with the words where it is no picture', async () => {
    const at = await decoding()
    at.decodes[0]?.fail()
    await at.drawn
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`])
  })

  it('gives a plain cover where it takes too long', async () => {
    const at = await decoding()
    at.waits[1]?.()
    await at.drawn
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`])
  })
})

// A picture that stands for long looks like a frozen game, such as on a first change of side.
describe('the words of a cover with a picture that stays', () => {
  const picture = async () => {
    const at = page()
    const drawn = at.cover.draw(WORDS)
    at.pictures[0]?.(Uint8Array.of(7))
    await drawn
    return at
  }

  it('come once it has been up for two seconds, and take a newer turn', async () => {
    const at = await picture()
    expect(SAY_MS).toBe(2000)
    await at.cover.draw('Going to turn 3')
    expect(only(at.log)).toEqual(['show 7'])
    await at.stayed()
    expect(only(at.log)).toEqual(['show 7', 'show words: Going to turn 3'])
    await at.cover.draw('Going to turn 4')
    expect(only(at.log).at(-1)).toBe('show words: Going to turn 4')
  })

  it('never come for a cover that went sooner, and the next one waits again', async () => {
    const at = await picture()
    at.cover.lift()
    at.drawn()
    await at.stayed()
    expect(only(at.log)).toEqual(['show 7', 'hide', 'calm'])
    const again = at.cover.draw(WORDS)
    at.pictures[1]?.(Uint8Array.of(8))
    await again
    await at.cover.draw(WORDS)
    expect(only(at.log).at(-1)).toBe('show 8')
  })
})

// Another replay takes the run (#242): a picture would show the battle that left.
describe('a blank cover', () => {
  it('lies over the game with its words at once, and asks for no picture', () => {
    const at = page()
    at.cover.blank(WORDS)
    expect(at.pictures).toHaveLength(0)
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`])
    expect(at.log.slice(0, 3)).toEqual(['resume', 'rush', 'repeat 250'])
  })

  it('takes the picture off a cover that is up, also one about to go', async () => {
    const at = page()
    const first = at.cover.draw(WORDS)
    at.pictures[0]?.(Uint8Array.of(1))
    await first
    at.cover.lift()
    at.cover.blank('Going to turn 3')
    at.drawn()
    await at.cover.draw('Going to turn 4')
    expect(only(at.log)).toEqual([
      'show 1',
      'show plain: Going to turn 3',
      'show words: Going to turn 4',
    ])
    expect(at.log.filter((line) => line === 'repeat 250')).toHaveLength(1)
  })

  it('drops a picture that was on its way, and goes with a lift', async () => {
    const at = page()
    const first = at.cover.draw(WORDS)
    at.cover.blank(WORDS)
    at.pictures[0]?.(Uint8Array.of(1))
    await first
    await at.stayed()
    at.cover.lift()
    at.drawn()
    expect(only(at.log)).toEqual([`show plain: ${WORDS}`, 'hide', 'calm'])
    void at.cover.draw(WORDS)
    expect(at.pictures).toHaveLength(2)
  })

  it('waits for the game like any cover', () => {
    const at = page()
    at.game.runs = false
    at.cover.blank(WORDS)
    expect(at.log).toEqual([])
  })
})

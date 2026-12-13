import { describe, expect, it } from 'vitest'

import {
  isSilentSound,
  verdictLine,
  runFaults,
  type RunTraffic,
  sceneLines,
  strayRequests,
  type Winners,
  winnerFaults,
} from './live-emerald-practice-verdict.ts'

const WON: Winners = {
  log: ['|turn|9', '|win|Practice Player'],
  line: 'Practice Player won.',
  outcome: 'nearWon',
}
const NAMES = { near: 'Practice Player', far: 'Practice Foe' }

describe('the winner in three places (#194)', () => {
  it('passes when Showdown’s log, the page’s line and the module agree', () => {
    expect(winnerFaults(WON, NAMES)).toEqual([])
    expect(
      winnerFaults(
        { log: ['|win|Practice Foe'], line: 'Practice Foe won.', outcome: 'farWon' },
        NAMES,
      ),
    ).toEqual([])
    const tie: Winners = { log: ['|tie'], line: 'The battle ended in a tie.', outcome: 'tie' }
    expect(winnerFaults(tie, NAMES)).toEqual([])
  })

  it.each([
    [{ log: ['|win|Practice Foe'] }, 'the page'],
    [{ line: 'Practice Foe won.' }, 'the page names Practice Foe'],
    [{ outcome: 'farWon' }, 'the module names Practice Foe'],
    [{ outcome: 'none' }, 'the module names nobody'],
    [{ line: '' }, 'the page names nobody'],
    [{ log: [] }, 'Showdown’s log names no winner'],
    [{ log: ['|win|Somebody'] }, 'neither player'],
  ] as const)('fails by name on %j', (change, says) => {
    expect(winnerFaults({ ...WON, ...change }, NAMES).join('; ')).toContain(says)
  })
})

const CLEAN: RunTraffic = { aborted: [], stray: [], refused: [], pageErrors: [], page: [] }

describe('what left the machine (#194)', () => {
  it('passes with nothing but the two hosts the pinned server asks by itself', () => {
    const refused = ['live-guard: refused pokemonshowdown.com:443']
    expect(runFaults({ ...CLEAN, refused })).toEqual([])
  })

  it.each([
    [{ aborted: ['https://play.example/x'] }, 'https://play.example/x'],
    [{ stray: ['https://b.example/'] }, 'https://b.example/'],
    [{ refused: ['live-guard: refused c.example:443'] }, 'c.example'],
    [{ pageErrors: ['x is undefined'] }, 'x is undefined'],
    [{ page: ['POST /live/: not GET or HEAD'] }, 'POST /live/'],
  ])('fails by name on %j', (change, name) => {
    expect(runFaults({ ...CLEAN, ...change }).join('; ')).toContain(name)
  })

  it('lists each request off the two pages’ origins, sockets too', () => {
    const origins = ['http://127.0.0.1:5186', 'http://127.0.0.1:5192']
    const seen = [
      'http://127.0.0.1:5186/live/emerald/',
      'ws://127.0.0.1:5192/showdown/1/a/websocket',
      'blob:http://127.0.0.1:5186/1',
      'data:image/png;base64,AA',
    ]
    expect(strayRequests(seen, origins)).toEqual([])
    const off = ['http://127.0.0.1:5190/x', 'wss://sim.example/showdown']
    expect(strayRequests([...seen, ...off, ...off], origins)).toEqual(off)
  })
})

// Scene: the checkout of Showdown's client holds no sounds, so its first one answers 404, and the
// client leaves the failed play as a page error.
describe('the sound that Showdown’s client has no file for (#194)', () => {
  const sound = {
    message: 'Failed to load because no supported source was found.',
    showdown: true,
    missing: ['http://127.0.0.1:5192/audio/notification.wav'],
  }

  it('is no fault in the Showdown tab once a sound answered 404', () => {
    expect(isSilentSound(sound)).toBe(true)
  })

  it.each([
    { showdown: false },
    { missing: [] },
    { missing: ['http://127.0.0.1:5192/sprites/ani/x.gif'] },
    { message: 'x is undefined' },
  ])('stays a fault with %j', (change) => {
    expect(isSilentSound({ ...sound, ...change })).toBe(false)
  })
})

describe('the scenes (#194)', () => {
  it('names each scene that did not come up', () => {
    const seen = new Map([
      ['move', 20],
      ['tera', 0],
      ['switch', 2],
      ['forced', 4],
      ['bag', 1],
      ['locked', 1],
    ])
    expect(sceneLines(seen)).toEqual([
      'scenes: move 20, switch 2, forced 4, bag 1, locked 1',
      'NOT IN THIS BATTLE: tera, refused',
    ])
    for (const scene of ['tera', 'refused']) seen.set(scene, 1)
    expect(sceneLines(seen)).toHaveLength(1)
  })
})

describe('the last line of a run', () => {
  it('says passed, failed, or that a short run compared no winner', () => {
    expect(verdictLine([], undefined, '3.0')).toBe('passed in 3.0 min')
    expect(verdictLine(['x'], undefined, '3.0')).toBe('FAILED in 3.0 min')
    expect(verdictLine([], 4, '1.2')).toBe(
      'short run ended after 4 turns; no winner compared, in 1.2 min',
    )
    expect(verdictLine(['x'], 4, '1.2')).toBe('FAILED in 1.2 min')
  })
})

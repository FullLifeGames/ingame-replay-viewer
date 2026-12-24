import { describe, expect, it } from 'vitest'

import {
  pickFaults,
  SilentSounds,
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
describe('the sound that Showdown’s client has no file for (#194, #230)', () => {
  const SOUND = 'http://127.0.0.1:5192/audio/notification.wav'
  const NO_SOUND = 'Failed to load because no supported source was found.'
  const error = { tab: 'showdown', showdown: true, message: NO_SOUND }
  const missed = (tab: string, url = SOUND) => {
    const sounds = new SilentSounds<string>()
    sounds.answered404(tab, url)
    return sounds
  }

  it('is no fault in the Showdown tab, once for each sound that answered 404', () => {
    const sounds = missed('showdown')
    expect(sounds.excuses(error)).toBe(true)
    expect(sounds.excuses(error)).toBe(false)
    sounds.answered404('showdown', SOUND)
    expect(sounds.excuses(error)).toBe(true)
  })

  it('stays a fault for a 404 of another tab', () => {
    expect(missed('emerald').excuses(error)).toBe(false)
  })

  it.each([[{ showdown: false }], [{ message: 'x is undefined' }], [{ tab: undefined }]])(
    'stays a fault with %j',
    (change) => {
      expect(missed('showdown').excuses({ ...error, ...change })).toBe(false)
    },
  )

  it('stays a fault after a 404 that is no sound', () => {
    const sprite = 'http://127.0.0.1:5192/sprites/ani/x.gif'
    expect(missed('showdown', sprite).excuses(error)).toBe(false)
  })
})

// Scene: the lead is picked in the Showdown tab, and each pick after it in the game.
describe('the picks Showdown got against the page’s (#230)', () => {
  const HANDED = ['move 1|3', 'switch 2|5']
  const SENT = ['/choose team 123456|2', '/choose move 1|3', '/choose switch 2|5']

  it('passes when the tab sent each pick of the page, in order', () => {
    expect(pickFaults(SENT, HANDED)).toEqual([])
  })

  it.each([
    [
      'a missing one',
      SENT.slice(0, 2),
      'pick 2: Showdown got none, the page handed out switch 2|5',
    ],
    [
      'a wrong one',
      [SENT[0], '/choose move 2|3', SENT[2]],
      'pick 1: Showdown got move 2|3, the page handed out move 1|3',
    ],
    [
      'a doubled one',
      [SENT[0], SENT[1], SENT[1], SENT[2]],
      'pick 2: Showdown got move 1|3, the page handed out switch 2|5',
    ],
  ])('fails by name on %s', (_what, sent, fault) => {
    expect(pickFaults(sent as string[], HANDED)[0]).toBe(fault)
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

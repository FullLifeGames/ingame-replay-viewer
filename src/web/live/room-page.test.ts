// The room's page with a made-up third game (#248), so nothing in it rests on Black 2 or Emerald.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Note } from './room-note'
import { fakePage } from './room-dom-testing'
import { type GameInRoom, roomPage } from './room-page'
import { PORT_MS, SHOWDOWNS_VIEW } from './room-port'

/** The browser's store of game files, one per name. */
const kept = vi.hoisted(() => new Map<string, File>())
vi.mock('../kept-file.ts', () => ({
  indexedBox: () => undefined,
  keptFile: (_open: unknown, game: string, passes: (file: File) => Promise<boolean>) => ({
    read: async () => {
      const found = kept.get(game)
      return found && (await passes(found)) ? found : undefined
    },
    write: (file: File) => {
      kept.set(game, file)
      return Promise.resolve('kept')
    },
    forget: () => {
      kept.delete(game)
      return Promise.resolve(true)
    },
  }),
}))

const LOOK_MS = 500
const file = (name = 'tin.bin') => new File(['tin'], name)

/** The page of a game called Tin, set up in the room, or in a tab of its own. */
function tin({ framed = true, away }: { framed?: boolean; away?: GameInRoom['away'] } = {}) {
  const page = fakePage(framed, ['talk', 'news'])
  const now = {
    started: false,
    note: undefined as Note | undefined,
    over: false,
    silent: undefined as string | undefined,
  }
  const seen: string[] = []
  const alone: boolean[] = []
  const game: GameInRoom = {
    ...(away && { away }),
    name: 'Tin',
    keptAs: 'tin',
    pickLine: 'Pick your Tin file.',
    licences: './papers.html',
    lines: ['news', 'talk'],
    passes: ({ name }) => Promise.resolve(name === 'tin.bin'),
    started: () => now.started,
    focus: () => seen.push('focus'),
    sound: {
      hush: () => seen.push('hush'),
      restore: () => seen.push('restore'),
      silent: () => now.silent,
    },
    look: (without) => {
      alone.push(without)
      return now
    },
    wake: () => seen.push('wake'),
    fit: () => {
      seen.push(page.get('room-bar').hidden ? 'fit without the bar' : 'fit')
      return { look: () => seen.push('look at the size') }
    },
  }
  const room = roomPage(game)
  return { page, now, seen, alone, room }
}

/** The same in the room, with the parts that only the frame has. */
function inFrame() {
  const { room, ...rest } = tin()
  if (room === undefined) throw new Error('the page is not in the room')
  return { ...rest, room }
}

const looks = (count = 1) => vi.advanceTimersByTimeAsync(count * LOOK_MS)

beforeEach(() => {
  vi.useFakeTimers()
  kept.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("a game's page in a tab of its own", () => {
  it('gets nothing of the room', async () => {
    const { page, room, seen } = tin({ framed: false })
    await looks()
    expect(room).toBeUndefined()
    expect(page.inserted).toEqual([])
    expect(page.root.classes.size).toBe(0)
    expect(seen).toEqual([])
  })
})

describe("a game's page in the battle room", () => {
  it('has the bar first, and the room’s parts between the game and the list', () => {
    const { page, seen } = inFrame()
    expect(page.inserted.map(({ place }) => place)).toEqual([
      'afterbegin body',
      'beforebegin beside',
    ])
    expect([...page.root.classes]).toEqual(['in-room'])
    expect(page.properties.get('--room-bar')).toBe('44px')
    expect(page.get('room-lines').children.map(({ id }) => id)).toEqual(['news', 'talk'])
    expect(seen).toEqual(['fit'])
  })

  it('speaks of the given game alone', () => {
    const { page } = inFrame()
    const html = page.inserted.map((each) => each.html).join('')
    for (const said of ['Tin', 'Pick your Tin file.', './papers.html']) {
      expect(html).toContain(said)
    }
    expect(html).not.toMatch(/Black 2|Emerald|Gen \d/i)
  })
})

describe('the game file of a game in the room', () => {
  it('is asked for in the game’s place, with the status line and the keys there', async () => {
    const { page, room, seen } = inFrame()
    room.takeKept(() => Promise.resolve())
    await looks()
    expect(page.get('room-pick').hidden).toBe(false)
    expect(page.get('room-pick').children.map(({ id }) => id)).toEqual(['status'])
    page.connect().say('focus')
    expect(page.focused()).toBe('room-file')
    const opened = vi.fn()
    page.get('dump').addEventListener('click', opened)
    page.get('room-file').click()
    expect(opened).toHaveBeenCalledOnce()
    expect(seen).not.toContain('focus')
  })

  it('is kept under the game’s own name once picked', async () => {
    const { page, room } = inFrame()
    room.takeKept(() => Promise.resolve())
    await looks()
    const picked = file()
    room.picked(picked)
    await looks()
    expect([...kept]).toEqual([['tin', picked]])
    expect(page.get('room-pick').hidden).toBe(true)
    expect(page.get('room-lines').children.at(-1)?.id).toBe('status')
    expect(page.get('room-kept-line').textContent).toBe(
      'Tin stays in this browser for the next battle.',
    )
  })

  // Firefox takes a deleted file's bytes away from a start that has not read them yet.
  it('is not forgotten before a start from the kept one is through', async () => {
    kept.set('tin', file())
    const { page, room, now } = inFrame()
    room.takeKept((found) => {
      room.picked(found)
      return Promise.resolve()
    })
    await looks(2)
    expect(page.get('room-forget').hidden).toBe(true)
    now.started = true
    await looks()
    expect(page.get('room-forget').hidden).toBe(false)
    page.get('room-forget').click()
    await looks()
    expect(kept.size).toBe(0)
  })

  it('goes through the game’s own check', async () => {
    kept.set('tin', file('other.bin'))
    const { page, room } = inFrame()
    const use = vi.fn(() => Promise.resolve())
    room.takeKept(use)
    await looks()
    expect(use).not.toHaveBeenCalled()
    expect(page.get('room-pick').hidden).toBe(false)
  })

  it('and the port are both there before the page joins', async () => {
    const { page, room } = inFrame()
    const joined = vi.fn()
    void room.ready.then(joined)
    room.picked(file())
    await looks()
    expect(joined).not.toHaveBeenCalled()
    page.connect()
    await looks()
    expect(joined).toHaveBeenCalledOnce()
    expect(window).toHaveProperty('irvAddon')
  })
})

describe('the note in the game’s place', () => {
  it('shows what the game finds, and wakes the game at a key for its sound', async () => {
    const { page, now, seen } = inFrame()
    now.note = { kind: 'sound', text: 'Press for the sound.' }
    await looks()
    const note = page.get('room-note')
    expect([note.hidden, note.dataset.kind, note.line.textContent]).toEqual([
      false,
      'sound',
      'Press for the sound.',
    ])
    seen.length = 0
    page.key()
    expect(seen).toEqual(['wake', 'focus'])
    expect(note.hidden).toBe(true)
  })

  // Scene: the player tabs to the sound button and presses Enter while the note asks for a press.
  it('leaves the focus on a button whose key ends the note', async () => {
    const { page, now, seen } = inFrame()
    now.note = { kind: 'sound', text: 'Press for the sound.' }
    await looks()
    seen.length = 0
    page.key('room-sound')
    expect(seen).toEqual(['wake'])
  })

  it('leaves the focus with an open panel', async () => {
    const { page, now, seen, room } = inFrame()
    expect(room.panelOpen()).toBe(false)
    page.get('room-name').click()
    expect(room.panelOpen()).toBe(true)
    now.note = { kind: 'sound', text: 'Press for the sound.' }
    await looks()
    seen.length = 0
    page.key()
    expect(seen).toEqual(['wake'])
    expect(page.focused()).toBe('room-kept')
  })

  // Scene: the page has its file from the browser, so no press was made in the frame yet. Escape and
  // a bare modifier give the page no user activation, and the browser goes on holding the sound.
  it('keeps the note at a key that activates nothing, and ends it at a press that does', async () => {
    const activation = { hasBeenActive: false }
    vi.stubGlobal('navigator', { userActivation: activation })
    const { page, now, seen } = inFrame()
    now.note = { kind: 'sound', text: 'Press for the sound.' }
    await looks()
    seen.length = 0
    page.key()
    expect(seen).toEqual([])
    expect(page.get('room-note').hidden).toBe(false)
    activation.hasBeenActive = true
    page.key()
    expect(seen).toEqual(['wake', 'focus'])
    expect(page.get('room-note').hidden).toBe(true)
  })

  it('leaves a stop alone at a key and a click', async () => {
    const { page, now, seen } = inFrame()
    now.note = { kind: 'stopped', text: 'Tin stopped.' }
    await looks()
    page.key()
    page.get('room-note').click()
    expect(seen).not.toContain('wake')
    expect(page.get('room-note').hidden).toBe(false)
  })

  it('hears that the add-on stays away, until the port comes after all', async () => {
    const { page, alone } = inFrame()
    await looks()
    expect(alone).toEqual([false])
    await vi.advanceTimersByTimeAsync(PORT_MS)
    expect(alone.at(-1)).toBe(true)
    page.connect()
    await looks()
    expect(alone.at(-1)).toBe(false)
  })
})

describe('the words over the port', () => {
  it('take the way back, or the close once the game is over', async () => {
    const { page, now } = inFrame()
    const { heard } = page.connect()
    const back = page.get('room-back')
    expect(back.textContent).toBe(SHOWDOWNS_VIEW)
    back.click()
    now.over = true
    await looks()
    expect(back.textContent).toBe('Close the game')
    back.click()
    const words = ['larger', 'waiting', 'back', 'show', 'close'].map((room) => ({ room }))
    expect(heard).toEqual([{ content: [] }, ...words])
  })

  // Scene: a pad still speaks to a game in a frame that is out of sight.
  it('tell a game that shuts its pads when the frame goes out of sight and comes back', () => {
    const away: boolean[] = []
    const { page } = tin({ away: (on) => away.push(on) })
    const { say } = page.connect()
    say('hidden')
    say('focus')
    say('shown')
    expect(away).toEqual([true, false])
  })

  it('silence the game out of sight, and give it the keys', () => {
    const { page, seen } = inFrame()
    const { say } = page.connect()
    seen.length = 0
    say('hidden')
    say('shown')
    say('focus')
    expect(seen).toEqual(['hush', 'restore', 'focus'])
  })

  it('turn the sound button off for good, with the reason, in a game without sound', async () => {
    const { page, now } = inFrame()
    const button = page.get('room-sound')
    await looks()
    expect([button.disabled, button.title]).toEqual([false, ''])
    now.silent = 'Tin has no sound here.'
    await looks()
    expect([button.disabled, button.title]).toEqual([true, 'Tin has no sound here.'])
    expect(button.attributes.get('aria-label')).toBe('Tin has no sound here.')
    expect(button.classes.has('off')).toBe(true)
  })

  it('look at the size twice a second', async () => {
    const { seen } = inFrame()
    await looks(2)
    expect(seen.filter((each) => each === 'look at the size')).toHaveLength(2)
  })
})

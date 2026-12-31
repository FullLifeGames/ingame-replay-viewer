// The page and the add-on's frame joined, with the page's words on their way (#270). The player
// presses the page's buttons and drags the window's edge faster than the words arrive, so a word
// about a press comes in while the add-on still waits for an answer on where Showdown's buttons
// stand. No look of the browser's shows the frame over those buttons once they stand under the
// scene.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isRecord } from '../../live/relay'
import { fakePage } from '../live/room-dom-testing'
import { roomViews } from '../live/room-views'
import { isButtons, isStand, isStandWord, isView } from '../live/room-port'
import type { RoomSight } from './room-view'
import { battle, playing, SCENE, type Tab } from './room-view-testing'
import { ROOM } from './testing'

/** The browser's frame, and how long the page's words take, in ms. */
const FRAME = 16
const LATE = 400
const LOW = { width: 1100, height: 560 }
const GROWN = { width: 1100, height: 620 }
/** Both clients draw their buttons into the scene up to here. */
const LAST_LOW = 570

interface Setup {
  readonly client: 'old' | 'new'
  readonly size: 'larger' | 'smaller'
}

/** The room as the client draws it in the window. Our rule holds the old client's strip under the
 * scene for as long as it stands. */
function roomIn({ size, column }: Tab['page'], client: Setup['client']): Partial<RoomSight> {
  const room = { left: -1, top: 56, width: size.width / 2 + 318, height: size.height - 56 }
  const held = client === 'old' && column?.buttons !== undefined
  if (size.height > LAST_LOW || held) return { room, buttons: 'under' }
  return { room, buttons: 'inside', overlaid: true }
}

/** The height of the frame where it lies over buttons under the scene, or none. */
function covering({ page, frame }: ReturnType<typeof playing>, client: Setup['client']): number[] {
  const height = frame.place?.frame.height ?? 0
  const free = page.column?.buttons ?? SCENE.height + 7
  return roomIn(page, client).buttons === 'inside' || free >= height ? [] : [height]
}

/** The bar's two buttons in the page, with a game that shows nothing. */
function viewsPage() {
  const page = fakePage(true, ['tin'])
  const bar = '<button id="room-view"></button><button id="room-stand"></button>'
  page.get('stage').insertAdjacentHTML('beforeend', bar)
  const place = page.get('tin') as unknown as HTMLElement
  return { page, views: { place, turned: () => undefined } }
}

/** Black 2 in play, and the page that it hears from `LATE` ms after each word: in a wide window for
 * a while, or in the window `opens`, where the frame has just opened. */
function joined({ client, size }: Setup, opens?: typeof LOW) {
  const { page, views } = viewsPage()
  const { heard, connect } = roomViews(views, () => undefined)
  const showdown = playing(opens ? { buttons: 'inside', overlaid: true } : { buttons: 'under' })
  const { frame, page: window } = showdown
  let now = 0
  // What the add-on said before the page answered got lost on the way (room-link.ts).
  let told = frame.words.findLastIndex(isButtons)
  let speaks = true
  const coming: { readonly at: number; readonly word: string }[] = []
  connect({
    postMessage: (message) => {
      if (speaks && isRecord(message)) coming.push({ at: now + LATE, word: String(message.room) })
    },
  })
  const arrive = (word: string) => {
    if (isView(word)) frame.heard.view(word)
    else if (isStandWord(word)) frame.heard.stand(word)
    else if (isButtons(word)) frame.heard.answers()
  }
  /** One of the browser's frames. */
  const look = (): number[] => {
    now += FRAME
    const due = coming.findIndex(({ at }) => at > now)
    for (const { word } of coming.splice(0, due < 0 ? coming.length : due)) arrive(word)
    showdown.see(ROOM, roomIn(window, client))
    for (const word of frame.words.slice(told)) if (isButtons(word) || isStand(word)) heard(word)
    told = frame.words.length
    return covering(showdown, client)
  }
  const looks = (ms: number) => Array.from({ length: Math.ceil(ms / FRAME) }, look).flat()
  showdown.follow(battle(1))
  frame.heard.size(size)
  if (opens) window.size = opens
  else looks(3 * LATE)
  return {
    looks,
    place: () => frame.place?.frame,
    press: (id: 'room-view' | 'room-stand') => {
      page.get(id).click()
    },
    turn: (to: typeof LOW) => {
      window.size = to
    },
    /** The page's words stay out from now on. */
    silence: () => {
      speaks = false
      coming.length = 0
    },
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

const SETUPS = (['old', 'new'] as const).flatMap((client) =>
  (['larger', 'smaller'] as const).map((size): Setup => ({ client, size })),
)

describe.each(SETUPS)('a low window that grows in the $client client, $size', (setup) => {
  type Joined = ReturnType<typeof joined>

  /** Grows the low window in steps of `by` px, each for 100 ms, and past the page's answer. */
  function grown({ turn, looks }: Joined, by: number): number[] {
    const saw: number[] = []
    for (let height = LOW.height + by; height <= GROWN.height; height += by) {
      turn({ ...GROWN, height })
      saw.push(...looks(100))
    }
    return [...saw, ...looks(3 * LATE)]
  }

  it.each([60, 10])('leaves the buttons free in steps of %i px', (by) => {
    const at = joined(setup)
    at.turn(LOW)
    at.looks(3 * LATE)
    expect(grown(at, by)).toEqual([])
    expect(at.place()).toMatchObject({ width: 640, height: 367 })
  })

  // Scene: "Both screens", "Stacked", "Top screen", the low window and the higher one, each this
  // long after the last. The answer about the low window arrives once it has grown.
  it.each([32, 48, 96, 160, 304])('leaves them free after presses %i ms apart', (pause) => {
    const at = joined(setup)
    for (const id of ['room-view', 'room-stand', 'room-view'] as const) {
      at.press(id)
      at.looks(pause)
    }
    at.turn(LOW)
    at.looks(pause)
    expect(grown(at, 60)).toEqual([])
    expect(at.place()).toMatchObject({ width: 640, height: 367 })
  })

  // Scene: the browser keeps "Stacked", and the window grows 96 ms after the frame opened. What the
  // page shows is unknown up to its first word, which is about the low window.
  it('leaves them free from the page’s first word on', () => {
    const kept = JSON.stringify({ stand: 'stacked' })
    vi.stubGlobal('localStorage', { getItem: () => kept, setItem: () => undefined })
    const at = joined(setup, LOW)
    at.looks(96)
    at.turn(GROWN)
    at.looks(LATE - 96)
    expect(at.looks(3 * LATE)).toEqual([])
    expect(at.place()).toMatchObject({ width: 640, height: 367 })
  })

  it.each([60, 10])('leaves them free while the page never answers, by %i px', (by) => {
    const at = joined(setup)
    at.turn(LOW)
    at.looks(3 * LATE)
    at.silence()
    expect(grown(at, by)).toEqual([])
  })
})

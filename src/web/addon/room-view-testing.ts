// Showdown's page by hand for the specs of the room's view (room-view.ts): the rooms in sight, the
// focus, the browser's frames and what the player sees of the button and our frame.

import type { ToPage } from '../live/room-port'
import { EMERALD_LIVE_PATH, LIVE_PAGE_PATH } from '../practice/live-names'
import { portStore } from './port-store'
import type { Box, Size } from './room-place'
import type { RoomGame } from './room-game'
import type { RoomHalf } from './room-half'
import { startRoomView } from './room-view'
import type { FrameHeard, FramePlace, ViewFrame } from './room-frame'
import type { Column } from './room-wide'
import type { Battle, RoomSight, ViewButton } from './room-view'
import { OTHER, ROOM } from './testing'

export const SCENE: Box = { left: 0, top: 56, width: 640, height: 360 }
export const COLUMN: Box = { ...SCENE, height: 844 }
export const EMERALD_ROOM = 'battle-gen9ou-7'

export const battle = (turn = 0, more: Partial<Battle> = {}): Battle => ({
  room: ROOM,
  turn,
  ended: false,
  late: false,
  ...more,
})

/** One frame that the view opened, as the player sees it. */
interface Shown {
  readonly game: string
  readonly heard: FrameHeard
  readonly words: ToPage[]
  /** The page took its port: before that the real frame gives nothing the focus. */
  answers: boolean
  place: FramePlace | undefined
  /** The size that a hidden frame was last given. */
  hiddenSize: Size | undefined
  line: boolean
  gone: boolean
}

/** What the view does to the page, as a spec reads it. */
interface PageState {
  button: ViewButton | undefined
  /** Who has the focus: `game`, a room by its name, or anything else. */
  focus: string
  /** A text field of the page holds the focus and the player's text. */
  typing: boolean
  /** Showdown's own sound is off. */
  quiet: boolean
  now: number
  /** Showdown's window. */
  size: { width: number; height: number }
  /** The monitor's pixels to each CSS pixel. */
  ratio: number
  /** The column that a room of Showdown's has for a larger frame. */
  column: Column | undefined
}

/** What the browser and the page server give: suspension, and the paths the server names. */
interface Has {
  readonly suspends?: boolean
  readonly paths?: readonly string[]
  /** The frame has no page that it could load. */
  readonly pageless?: boolean
}

const ALL = { suspends: true, paths: [LIVE_PAGE_PATH, EMERALD_LIVE_PATH] }

const given = (
  { suspends = ALL.suspends, paths = ALL.paths }: Has,
  rooms: ReadonlySet<string>,
  page: PageState,
) => ({
  typing: () => page.typing,
  holds: (room: string) => rooms.has(room),
  suspends,
  serves: (game: RoomGame) => paths.includes(game.page),
})

/** The frame's calls, kept in `shown`. */
const fakeFrame = (shown: Shown, page: PageState): ViewFrame => ({
  place: (place) => {
    shown.place = place
  },
  hide: (size) => {
    shown.place = undefined
    shown.hiddenSize = size
  },
  say: (word) => shown.words.push(word),
  focused: () => page.focus === 'game',
  focus: () => {
    if (shown.answers) page.focus = 'game'
  },
  blur: () => {
    page.focus = 'nothing'
  },
  line: (on) => {
    shown.line = on
  },
  remove: () => {
    shown.gone = true
  },
})

/** Opens a frame of the view's and keeps it in `frames`. */
const framesInto =
  (frames: Shown[], page: PageState, { pageless }: Has) =>
  ({ name }: RoomGame, heard: FrameHeard): ViewFrame => {
    const answered = () => {
      shown.answers = true
      heard.answered()
    }
    const shown: Shown = {
      game: name,
      heard: { ...heard, answered },
      answers: false,
      words: [],
      place: undefined,
      hiddenSize: undefined,
      line: false,
      gone: false,
    }
    frames.push(shown)
    return { ...fakeFrame(shown, page), pageless }
  }

const fakeSound = (page: PageState) => ({
  hush: () => {
    page.quiet = true
  },
  restore: () => {
    page.quiet = false
  },
})

const freshPage = (): PageState => ({
  button: undefined,
  focus: 'nothing',
  typing: false,
  quiet: false,
  now: 0,
  size: { width: 1600, height: 900 },
  ratio: 1,
  column: undefined,
})

/** Showdown's page with the view on it: the rooms in sight, the focus and the frames by hand. */
export function tab(first?: Battle, half?: RoomHalf, has: Has = {}) {
  const store = half?.store ?? portStore('showdown')
  const rooms = new Set([ROOM, OTHER, EMERALD_ROOM])
  const sights = new Map<string, RoomSight>()
  const frames: Shown[] = []
  const page = freshPage()
  let looks: (() => void)[] = []
  let tell: (battle: Battle | undefined) => void = () => undefined
  const onFollowed = (listener: typeof tell) => {
    tell = listener
  }
  startRoomView({
    half: half ?? { store, followed: () => first, onFollowed },
    sight: (room) => {
      const sight = sights.get(room)
      return sight && { ...sight, focused: page.focus === room }
    },
    size: () => page.size,
    ratio: () => page.ratio,
    widen: (column) => {
      page.column = column
    },
    button: (button) => {
      page.button = button
    },
    ...given(has, rooms, page),
    frame: framesInto(frames, page, has),
    sound: fakeSound(page),
    nextLook: (look) => looks.push(look),
    now: () => page.now,
  })
  /** The browser's next frame. */
  const look = () => {
    const due = looks
    looks = []
    for (const each of due) each()
  }
  const see = (room: string | undefined, more: Partial<RoomSight> = {}) => {
    sights.clear()
    if (room !== undefined) {
      sights.set(room, { scene: SCENE, room: COLUMN, focused: false, overlaid: false, ...more })
    }
    look()
  }
  const follow = (next: Battle | undefined) => {
    tell(next)
    look()
  }
  const press = () => {
    if (page.button?.press === undefined) throw new Error('no button to press shows')
    page.button.press()
  }
  return { store, rooms, frames, page, look, see, follow, press, waiting: () => looks.length }
}

export type Tab = ReturnType<typeof tab>

/** A tab in its battle at Team Preview, the button pressed and the page there. */
export function playing(more: Partial<RoomSight> = {}): Tab & { frame: Shown } {
  const showdown = tab()
  showdown.follow(battle())
  showdown.see(ROOM, more)
  showdown.press()
  const [frame] = showdown.frames
  if (frame === undefined) throw new Error('no frame came')
  frame.heard.answered()
  return { ...showdown, frame }
}

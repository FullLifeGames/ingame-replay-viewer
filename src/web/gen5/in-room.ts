// Black 2 in Showdown's battle room (#247): what the room's page (../live/room-page.ts) asks of the
// game. The top screen shows alone over Showdown's scene, with the bar beside it where there is
// room, or both screens show, stacked or beside each other, by the player's choice, else whichever
// is larger (../live/room-views.ts, ../addon/room-place.ts, #257). The screens show whole at every
// size of the frame. While the top screen shows alone, the frame is out of sight or the page presses
// keys, the player's own presses reach no game (room-input.ts). A frame in a page over plain http is no secure
// context, and nothing in this module needs one.
import './in-room.css'

import { BLACK2 } from '../addon/room-game.ts'
import { type Box, fitScreens, fitTop, type Layout, type Size } from '../addon/room-place.ts'
import { type GameInRoom, type Room, roomPage } from '../live/room-page.ts'
import { ROOM_BAR, type ViewWord } from '../live/room-port.ts'
import { roomWords } from '../live/room-words.ts'
import { element } from '../practice/elements.ts'
import { isBlack2 } from './dump-header.ts'
import type { GameSound } from './jump-sound.ts'
import { roomInput } from './room-input.ts'
import { aboveLine, pickLine } from './room-lines.ts'
import { isOver, type Look, roomNote } from './room-note.ts'
import { roomSpeed } from './room-speed.ts'

/** The core's option for the place of the two screens, and its value for each layout and for the
 * top screen alone. */
const LAYOUT_OPTION = 'melonds_screen_layout'
const LAYOUTS: Readonly<Record<Layout | 'top', string>> = {
  stacked: 'Top/Bottom',
  side: 'Left/Right',
  top: 'Top Only',
}
const TOP_SCREEN = { ...BLACK2.screens, count: 1 } as const

const box = (id: string) => element('the Gen 5 page in the battle room', id, HTMLElement)

/** What the page shows: the view, and the layout of both screens where one is asked for. */
interface Shown {
  readonly view: ViewWord
  readonly asked: Layout | undefined
}

/** Lays the bar and the stage out for `shown` in a page of `area`; the picture's place in the
 * stage. */
function layOut(area: Size, { view, asked }: Shown): { layout: Layout | 'top'; picture: Box } {
  const top = view === 'top' ? fitTop(area, TOP_SCREEN, ROOM_BAR) : undefined
  document.documentElement.classList.toggle('bar-beside', top?.bar === 'beside')
  const stage = box('stage')
  stage.style.width = top?.bar === 'beside' ? `${String(Math.floor(top.picture.width))}px` : ''
  if (top !== undefined) return { layout: 'top', picture: top.picture }
  return fitScreens({ width: area.width, height: area.height - ROOM_BAR }, BLACK2.screens, asked)
}

/** Fits the screens into the stage at each size of the frame and each view; `look` hands the layout
 * to the core once it runs, and again after each change. `laid` hears the layout it fits. */
function fitGame(
  shownNow: () => Shown,
  laid: (layout: Layout | 'top') => void,
): { look: () => void } {
  let layout: Layout | 'top' | undefined
  let told: Layout | 'top' | undefined
  const tell = () => {
    const game = window.EJS_emulator?.gameManager
    if (!window.gen5.started() || game === undefined || layout === undefined) return
    if (layout === told) return
    game.setVariable(LAYOUT_OPTION, LAYOUTS[layout])
    told = layout
  }
  const place = () => {
    const { clientWidth: width, clientHeight: height } = document.documentElement
    // A frame without a size is out of sight: the game keeps its place.
    if (width === 0 || height === 0) return
    const fit = layOut({ width, height }, shownNow())
    layout = fit.layout
    laid(layout)
    for (const side of ['left', 'top', 'width', 'height'] as const) {
      box('screen').style[side] = `${String(Math.floor(fit.picture[side]))}px`
    }
  }
  place()
  // The core reads its canvas at the same event. This listener comes first, so the canvas has its
  // new size by then.
  window.addEventListener('resize', () => {
    place()
    tell()
  })
  return { look: tell }
}

/** Whether the browser draws with WebGL at all. */
function hasWebGl(): boolean {
  const canvas = document.createElement('canvas')
  return (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) !== null
}

const audioOf = () => window.EJS_emulator?.gameManager?.Module.AL?.currentCtx?.audioCtx

/** What the page finds of the game now. */
function lookAt(failed: Look['failed'], alone: boolean): Look {
  const progress = window.gen5.live?.progress()
  return {
    alone,
    started: window.gen5.started(),
    failed,
    stopped: progress?.phase === 'stopped' ? roomWords(progress.stopped ?? '') : undefined,
    audio: audioOf()?.state,
    frame: window.gen5.frames(),
  }
}

/** The note by the last two looks at the game, and the press that a held sound waits for. */
function watchGame(): Pick<GameInRoom, 'look' | 'wake'> & Pick<Black2Room, 'noStart'> {
  let last: Look | undefined
  let failed: Look['failed']
  return {
    look: (alone) => {
      if (window.EJS_emulator?.failedToStart === true) failed ??= hasWebGl() ? 'other' : 'webgl'
      const now = lookAt(failed, alone)
      const note = roomNote(now, last)
      last = now
      return { note, over: isOver(window.gen5.live?.progress().phase, failed) }
    },
    noStart: () => {
      failed ??= 'other'
    },
    wake: () => {
      last = undefined
      void audioOf()?.resume()
    },
  }
}

/** The two lines of the bar that go by the view: where to pick, and live play's line above the game. */
function roomLines(viewNow: () => ViewWord) {
  const where = document.createElement('p')
  where.id = 'room-where'
  where.setAttribute('role', 'status')
  let above = ''
  const write = (line: Element | null, text: string) => {
    if (line && line.textContent !== text) line.textContent = text
  }
  const look = () => {
    const hasFile = ['room-pick', 'room-reading'].every((id) => box(id).hidden !== false)
    const progress = window.gen5.live?.progress()
    const catchesUp = progress?.going !== undefined
    write(where, pickLine(viewNow(), progress, hasFile))
    write(box('above-game').querySelector('p'), aboveLine(above, viewNow(), catchesUp))
  }
  return {
    look,
    /** Puts the line into the bar, before the status line, which hides while it speaks. */
    enter: () => {
      box('above-game').after(where)
    },
    above: (line: string) => {
      above = line
      look()
    },
  }
}

export interface Black2Room extends Room {
  /** Live play's line above the game. */
  readonly above: (line: string) => void
  /** The player picks among Showdown's own buttons, and the game's menu does not show. */
  readonly picksElsewhere: () => boolean
  /** The layout of the screens as the page fitted them last. */
  readonly layout: () => Layout | 'top'
  /** The emulator does not start: the page got no core for it. */
  readonly noStart: () => void
}

/** The player's presses, shut off where `view` or live play asks for it. */
const inputTo = (hidden: () => boolean) =>
  roomInput({
    emulator: () => window.EJS_emulator,
    hidden,
    progress: () => window.gen5.live?.progress(),
    place: box('game'),
    window,
  })

/** Sets the page up for Showdown's battle room; undefined in a tab of its own. `sound` is the game's
 * for the room's own silence, beside the cover's. */
export function inRoom(sound: GameSound): Black2Room | undefined {
  let shown: Shown = { view: 'both', asked: undefined }
  let away = false
  let laid: Layout | 'top' = 'top'
  const viewNow = () => shown.view
  const lines = roomLines(viewNow)
  const { look, wake, noStart } = watchGame()
  const input = inputTo(() => away || viewNow() === 'top')
  const room = roomPage({
    name: BLACK2.name,
    keptAs: 'black2',
    pickLine:
      'To play this battle here, pick your Black 2 (USA) game file, which stays in this browser.',
    licences: '/licences.html',
    lines: ['link', 'above-game'],
    passes: isBlack2,
    started: () => window.gen5.started(),
    takes: () => ['entry', 'playing', 'menu'].includes(window.gen5.live?.progress().phase ?? ''),
    stands: () => window.gen5.started() && window.gen5.live?.progress().going === undefined,
    catchesUp: () => window.gen5.live?.progress().going !== undefined,
    focus: () => window.EJS_emulator?.elements?.parent.focus(),
    away: (on) => {
      away = on
    },
    sound,
    fit: () =>
      fitGame(
        () => shown,
        (layout) => {
          laid = layout
        },
      ),
    views: {
      place: box('game'),
      turned: (view, asked) => {
        shown = { view, asked }
        lines.look()
        input.look()
        // The page fits the screens at it, and the core reads its canvas anew.
        window.dispatchEvent(new Event('resize'))
      },
    },
    look: (alone) => {
      lines.look()
      input.look()
      return look(alone)
    },
    wake,
  })
  if (room === undefined) return undefined
  lines.enter()
  roomSpeed(box('room-kept'), box('room-name'), () => window.gen5.figures())
  return {
    ...room,
    above: lines.above,
    picksElsewhere: () => viewNow() === 'top',
    layout: () => laid,
    noStart,
  }
}

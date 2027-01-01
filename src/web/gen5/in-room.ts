// Black 2 in Showdown's battle room (#247): what the room's page (../live/room-page.ts) asks of the
// game. The top screen shows alone over Showdown's scene, with the bar beside it where there is
// room, or both screens show, stacked or beside each other, by the player's choice, else whichever
// is larger (../live/room-views.ts, ../addon/room-place.ts, #257). The screens show whole at every
// size of the frame, and in the larger one by its rule (../addon/room-fit.ts, #268). While the top
// screen shows alone, the frame is out of sight or the page presses keys, the player's own presses
// reach no game (room-input.ts). A frame in a page over plain http is no secure context, and
// nothing in this module needs one.
import './in-room.css'

import { fitGrown } from '../addon/room-fit.ts'
import { BLACK2 } from '../addon/room-game.ts'
import { type Box, fitScreens, fitTop, type Layout, type Size } from '../addon/room-place.ts'
import { barFor, layBar } from '../live/room-narrow.ts'
import { type Room, roomPage } from '../live/room-page.ts'
import type { ViewWord } from '../live/room-port.ts'
import { element } from '../practice/elements.ts'
import { isBlack2 } from './dump-header.ts'
import type { GameSound } from './jump-sound.ts'
import type { KeptPictures } from './picture-shelf.ts'
import { roomInput } from './room-input.ts'
import { aboveLine, pickLine } from './room-lines.ts'
import { roomSpeed } from './room-speed.ts'
import { type NoStart, watchGame } from './room-watch.ts'
import type { SceneryControl } from './live-scenery.ts'
import { roomScenery } from './room-scenery.ts'
import { sceneryPictures } from './scenery-pictures.ts'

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

/** The place of the screens and of the bar. */
interface Place {
  readonly layout: Layout | 'top'
  readonly bar: 'above' | 'beside'
  readonly picture: Box
}

/** The place in a frame of today's size, on whole CSS pixels. */
function todaysPlace(area: Size, { view, asked }: Shown): Place {
  const bar = barFor(area.width)
  const top = view === 'top' ? fitTop(area, TOP_SCREEN, bar) : undefined
  const fit =
    top ?? fitScreens({ width: area.width, height: area.height - bar }, BLACK2.screens, asked)
  const { left, top: down, width, height } = fit.picture
  const whole = Math.floor
  return {
    layout: 'layout' in fit ? fit.layout : 'top',
    bar: top?.bar ?? 'above',
    picture: { left: whole(left), top: whole(down), width: whole(width), height: whole(height) },
  }
}

/** The place in the larger frame. Its values stay as they are: a whole multiple of the screen's
 * pixels need not be one of the CSS pixels (#268). */
function grownPlace(area: Size, { view, asked }: Shown): Place {
  const screens = view === 'top' ? TOP_SCREEN : BLACK2.screens
  const around = { bar: barFor(area.width), ratio: window.devicePixelRatio, asked }
  const { bar, picture } = fitGrown(area, screens, around)
  const both = asked ?? (picture.width > picture.height ? 'side' : 'stacked')
  return { layout: view === 'top' ? 'top' : both, bar, picture }
}

/** Lays the bar and the stage out for `place` in a page `width` px wide; the layout of the
 * screens. */
function layOut(width: number, { layout, bar, picture }: Place): Layout | 'top' {
  layBar(document.documentElement, width, bar)
  box('stage').style.width = bar === 'beside' ? `${String(picture.width)}px` : ''
  for (const side of ['left', 'top', 'width', 'height'] as const) {
    box('screen').style[side] = `${String(picture[side])}px`
  }
  return layout
}

/** Fits the screens into the stage at each size of the frame and each view; `look` hands the layout
 * to the core once it runs, and again after each change. `laid` hears the layout it fits, and
 * `grown` says whether the frame stands larger. */
function fitGame(
  shownNow: () => Shown,
  laid: (layout: Layout | 'top') => void,
  grown: () => boolean,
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
    const fit = grown() ? grownPlace : todaysPlace
    layout = layOut(width, fit({ width, height }, shownNow()))
    laid(layout)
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

/** The two lines of the bar that go by the view: where to pick, and live play's line above the
 * game.
 */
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
    const overGame = aboveLine(above, viewNow())
    write(where, pickLine(viewNow(), progress, hasFile, overGame))
    write(box('above-game').querySelector('p'), overGame)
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

export interface Black2Room extends Room, NoStart {
  /** Live play's line above the game. */
  readonly above: (line: string) => void
  /** The player picks among Showdown's own buttons, and the game's menu does not show. */
  readonly picksElsewhere: () => boolean
  /** The layout of the screens as the page fitted them last. */
  readonly layout: () => Layout | 'top'
  /** The pictures of the sceneries, which go with the kept game file (#273). */
  readonly pictures: KeptPictures
  /** Puts the button and the panel of the sceneries into the room, over live play's `control`. */
  readonly scenery: (control: SceneryControl) => void
}

/** What the room's page writes and reads of Black 2 itself. */
const ON_THE_PAGE = {
  name: BLACK2.name,
  keptAs: 'black2',
  pickLine:
    'To play this battle here, pick your Black 2 (USA) game file, which stays in this browser.',
  licences: '/licences.html',
  lines: ['link', 'above-game'],
  passes: isBlack2,
}

/** What the game and its live play tell the room of how far they are. */
const HOW_FAR = {
  started: () => window.gen5.started(),
  takes: () => ['entry', 'playing', 'menu'].includes(window.gen5.live?.progress().phase ?? ''),
  stands: () => window.gen5.started() && window.gen5.live?.progress().going === undefined,
  catchesUp: () => window.gen5.live?.progress().going !== undefined,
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

/** The panel of the sceneries (room-scenery.ts), once live play's control of them is there. */
function sceneriesIn(pictures: KeptPictures) {
  let panel: { look: () => void } | undefined
  return {
    enter: (control: SceneryControl, add: Room['addPanel']) => {
      panel = roomScenery({ control, pictures, add })
    },
    look: () => panel?.look(),
  }
}

/** Sets the page up for Showdown's battle room; undefined in a tab of its own. `sound` is the
 * game's for the room's own silence, beside the cover's. */
export function inRoom(sound: GameSound): Black2Room | undefined {
  let shown: Shown = { view: 'both', asked: undefined }
  let away = false
  let laid: Layout | 'top' = 'top'
  const viewNow = () => shown.view
  const lines = roomLines(viewNow)
  const { look, wake, noStart } = watchGame()
  const input = inputTo(() => away || viewNow() === 'top')
  // The room hands out the row, and speaks of the file only after that.
  const pictures = sceneryPictures(() => room?.beside)
  const panel = sceneriesIn(pictures)
  const room = roomPage({
    ...ON_THE_PAGE,
    file: pictures.file,
    ...HOW_FAR,
    focus: () => window.EJS_emulator?.elements?.parent.focus(),
    away: (on) => {
      away = on
    },
    sound,
    fit: (grown) =>
      fitGame(
        () => shown,
        (layout) => {
          laid = layout
        },
        grown,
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
      panel.look()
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
    pictures,
    scenery: (control) => {
      panel.enter(control, room.addPanel)
    },
  }
}

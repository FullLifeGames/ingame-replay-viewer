// Black 2 in Showdown's battle room (#247): what the room's page (../live/room-page.ts) asks of the
// game. Both screens show whole at every size of the frame, stacked or beside each other, whichever
// is larger (../addon/room-place.ts). A frame in a page over plain http is no secure context, and
// nothing in this module needs one.
import './in-room.css'

import { BLACK2 } from '../addon/room-game.ts'
import { fitScreens, type Layout } from '../addon/room-place.ts'
import { type GameInRoom, type Room, roomPage } from '../live/room-page.ts'
import { roomWords } from '../live/room-words.ts'
import { element } from '../practice/elements.ts'
import { isBlack2 } from './dump-header.ts'
import { gameSound } from './jump-sound.ts'
import { isOver, type Look, roomNote } from './room-note.ts'

/** The core's option for the place of the two screens, and its value for each layout. */
const LAYOUT_OPTION = 'melonds_screen_layout'
const LAYOUTS: Readonly<Record<Layout, string>> = { stacked: 'Top/Bottom', side: 'Left/Right' }

const box = (id: string) => element('the Gen 5 page in the battle room', id, HTMLElement)

/** Fits the screens into the stage at each size of the frame; `look` hands the layout to the core
 * once it runs, and again after each change. */
function fitGame(): { look: () => void } {
  let layout: Layout | undefined
  let told: Layout | undefined
  const tell = () => {
    const game = window.EJS_emulator?.gameManager
    if (!window.gen5.started() || game === undefined || layout === undefined) return
    if (layout === told) return
    game.setVariable(LAYOUT_OPTION, LAYOUTS[layout])
    told = layout
  }
  const place = () => {
    const { clientWidth: width, clientHeight: height } = box('stage')
    // A frame without a size is out of sight: the game keeps its place.
    if (width === 0 || height === 0) return
    const fit = fitScreens({ width, height }, BLACK2.screens)
    layout = fit.layout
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
function watchGame(): Pick<GameInRoom, 'look' | 'wake'> {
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
    wake: () => {
      last = undefined
      void audioOf()?.resume()
    },
  }
}

/** Sets the page up for Showdown's battle room; undefined in a tab of its own. */
export function inRoom(): Room | undefined {
  return roomPage({
    name: BLACK2.name,
    keptAs: 'black2',
    pickLine:
      'To play this battle here, pick your Black 2 (USA) game file, which stays in this browser.',
    licences: '/licences.html',
    lines: ['link', 'above-game'],
    passes: isBlack2,
    started: () => window.gen5.started(),
    focus: () => window.EJS_emulator?.elements?.parent.focus(),
    sound: gameSound(() => window.EJS_emulator),
    fit: fitGame,
    ...watchGame(),
  })
}

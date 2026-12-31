// Emerald in Showdown's battle room (#248): what the room's page (room-page.ts) asks of the game,
// and what Emerald's page (main.ts) asks of the room. The page takes the add-on's port even where it
// cannot play a battle, and says why in the game's place. A frame in a page over plain http is no
// secure context, and nothing in this module needs one but the sound (emerald-room-sound.ts).
import './emerald-room.css'

import { fitGrown } from '../addon/room-fit'
import { EMERALD } from '../addon/room-game'
import { element } from '../practice/elements'
import { hasBaseSize } from '../rom'
import { BUILDING_LINE } from '../status'
import { goingText } from '../turn-lines'
import type { AudioOpener, Sound } from '../wasm/audio-opener'
import { fitPicture } from './emerald-picture'
import { roomAudio } from './emerald-room-sound'
import { emeraldRoomWords } from './emerald-room-words'
import type { Session } from './emerald-session'
import { barFor, layBar } from './room-narrow'
import { NO_PORT, type Note } from './room-note'
import { type GameInRoom, type Room, roomPage } from './room-page'
import { isRoomFrame } from './room-port'

interface EmeraldInRoom {
  readonly canvas: HTMLCanvasElement
  readonly audio: Pick<AudioOpener, 'openNow'>
  /** The battle's session; none on a page that cannot play. */
  readonly session: () => Session | undefined
}

export interface EmeraldRoom extends Pick<Room, 'ready' | 'takeKept'> {
  /** The page builds the game from `file`, which passed its check. */
  readonly picked: (file: File) => void
  /** The game is built. */
  readonly built: () => void
  /** The page cannot play, or its run failed, for the reason `line`. */
  readonly failed: (line: string) => void
  /** The sound for the run, asked for at the game's start, which it holds for a moment at most. */
  readonly sound: () => Promise<Sound>
  /** Whether a key that goes down at `target` is the game's. */
  readonly takesKey: (target: EventTarget | null) => boolean
}

const PAGE = 'the Emerald page in the battle room'

/** Moves the game to the room's place for it, with the list under it, away from the page. */
function takePlace(): HTMLElement {
  const stage = element(PAGE, 'stage', HTMLElement)
  document.body.append(stage)
  stage.append(element(PAGE, 'beside', HTMLElement))
  return stage
}

/** Fits the picture into `stage`, and the bar above or beside it, at each size of the frame and at
 * each look; in the larger frame by its rule. */
function fitted(
  canvas: HTMLCanvasElement,
  stage: HTMLElement,
  grown: () => boolean,
): { look: () => void } {
  const place = () => {
    const { clientWidth: width, clientHeight: height } = document.documentElement
    // A frame without a size is out of sight: the game keeps its place.
    if (width === 0 || height === 0) return
    const ratio = window.devicePixelRatio
    const area = { width, height }
    const { bar, picture } = grown()
      ? fitGrown(area, EMERALD.screens, { bar: barFor(width), ratio })
      : fitPicture(area, ratio, barFor(width))
    layBar(document.documentElement, width, bar)
    stage.style.width = bar === 'beside' ? `${String(picture.width)}px` : ''
    for (const side of ['left', 'top', 'width', 'height'] as const) {
      canvas.style[side] = `${String(picture[side])}px`
    }
  }
  place()
  window.addEventListener('resize', place)
  return { look: place }
}

/** What the page knows of its game beside the session: the build on its way, and why it failed. */
interface Fate {
  building: boolean
  failure: string | undefined
}

type Progress = ReturnType<Session['player']['progress']>

const stoppedOf = (progress: Progress | undefined): string | undefined =>
  progress?.phase === 'stopped' ? progress.stopped : undefined

/** The turn that the game goes to out of sight, in a battle past turn 1 (#260). */
const goingOf = (progress: Progress | undefined): number | undefined =>
  progress?.phase === 'playing' ? progress.going : undefined

/** The sentence in the game's place, the gravest first; `sound` gives the one that a press ends. The
 * turn that the game goes to stands there while no picture of it does. */
function noteOf(
  { building, failure }: Fate,
  progress: Progress | undefined,
  alone: boolean,
  sound: () => Note | undefined,
): Note | undefined {
  const stopped = stoppedOf(progress)
  const going = goingOf(progress)
  if (failure !== undefined) return { kind: 'failed', text: failure }
  if (alone) return { kind: 'failed', text: NO_PORT }
  if (stopped !== undefined) return { kind: 'stopped', text: emeraldRoomWords(stopped) }
  if (building) return { kind: 'busy', text: emeraldRoomWords(BUILDING_LINE) }
  return sound() ?? (going === undefined ? undefined : { kind: 'going', text: goingText(going) })
}

/** Whether the game runs and shows the battle's turn. */
const standsIn = (session: Session | undefined): boolean =>
  session?.run() !== undefined && goingOf(session.player.progress()) === undefined

/** The look at the game: its note, and whether it is over. `began` runs at the first look after the
 * game shows. */
function watched(
  session: EmeraldInRoom['session'],
  fate: Fate,
  sound: () => Note | undefined,
  began: () => void,
): GameInRoom['look'] {
  let started = false
  return (alone) => {
    const progress = session()?.player.progress()
    if (!started && standsIn(session())) {
      started = true
      began()
    }
    const ended = progress?.phase === 'stopped' || progress?.phase === 'ended'
    return {
      note: noteOf(fate, progress, alone, sound),
      over: fate.failure !== undefined || ended,
    }
  }
}

/** Sets Emerald's page up for Showdown's battle room; undefined in a tab of its own. */
export function emeraldRoom({ canvas, audio, session }: EmeraldInRoom): EmeraldRoom | undefined {
  if (!isRoomFrame(window)) return undefined
  const stage = takePlace()
  const fate: Fate = { building: false, failure: undefined }
  const run = () => session()?.run()
  const sound = roomAudio(audio, window.isSecureContext, run)
  const focus = () => {
    canvas.focus()
  }
  canvas.tabIndex = 0
  // Before the game the empty canvas is a black box on the stage. It can take the keys all the same.
  canvas.style.opacity = '0'
  // A frame that takes the focus by itself would take it from Showdown's chat. The prompt's button
  // may hold it still, out of sight.
  const began = () => {
    canvas.style.opacity = ''
    const at = document.activeElement
    if (document.hasFocus() && (at === document.body || at?.id === 'room-file')) focus()
  }
  const room = roomPage({
    name: EMERALD.name,
    keptAs: 'emerald',
    pickLine:
      'To play this battle here, pick your US Emerald game file, which stays in this browser.',
    licences: './licences.html',
    lines: ['link'],
    passes: (file) => Promise.resolve(hasBaseSize(file)),
    started: () => run() !== undefined,
    stands: () => standsIn(session()),
    takes: () => ['playing', 'menu'].includes(session()?.player.progress().phase ?? ''),
    catchesUp: () => goingOf(session()?.player.progress()) !== undefined,
    focus,
    sound,
    look: watched(session, fate, sound.note, began),
    wake: sound.wake,
    fit: (grown) => fitted(canvas, stage, grown),
  })
  if (room === undefined) return undefined
  return {
    ready: room.ready,
    takeKept: room.takeKept,
    picked: (file) => {
      fate.building = true
      room.picked(file)
    },
    built: () => {
      fate.building = false
    },
    failed: (line) => {
      fate.failure = emeraldRoomWords(line)
    },
    sound: sound.ready,
    takesKey: (target) => !room.panelOpen() && (target === canvas || target === document.body),
  }
}

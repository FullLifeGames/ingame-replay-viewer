// What the player sees of the game in Showdown's battle room (#247), read from Showdown's page: the
// scene, the room and the frame by their rectangles, who has the keys, and whether the frame stands
// where it belongs; and the ways out of the room and back. The specs of the room and the run with
// the real game (scripts/gen5-room-run.ts) share it.
import type { FrameLocator, Page } from '@playwright/test'

import { overlapOf } from '../scripts/live-room-crossing.ts'
import type { Box, Size } from '../src/web/addon/room-place.ts'

/** A window of Showdown and the battle room it plays in. */
export interface RoomWindow {
  readonly s: Page
  readonly room: string
}

/** What the player sees now: the rectangles by the page, and what lies under the frame's middle. */
export interface Seen {
  readonly scene: Box | undefined
  readonly room: Box | undefined
  /** The chat with Showdown's controls begins right under the scene. */
  readonly flush?: boolean
  readonly frame: Box | undefined
  /** What the add-on's style rule says of the larger frame (#268): the battle's column is `width`
   * wide, and Showdown's buttons begin `buttons` px under the room's top. None while no rule
   * stands. */
  readonly larger?: { readonly width: number; readonly buttons?: number } | undefined
  readonly focus: 'game' | 'room' | 'elsewhere'
  /** The line around the frame shows. */
  readonly line: boolean
  readonly muted: boolean
  /** The window's own size. */
  readonly window: Size
}

/** The parts of the DOM that `seenIn` reads; the e2e compiles without its types. */
interface SeenElement {
  readonly className: string
  getBoundingClientRect(): Box
  getClientRects(): { readonly length: number }
  querySelector(selector: string): SeenElement | null
  contains(other: unknown): boolean
}
interface SeenScope {
  document: {
    activeElement: SeenElement | null
    querySelector(selector: string): SeenElement | null
    querySelectorAll(selector: 'style'): Iterable<{ readonly textContent: string }>
  }
  getComputedStyle(element: unknown): { visibility: string }
  BattleSound: { muted: boolean }
  innerWidth: number
  innerHeight: number
}

/** Runs in Showdown's page. */
function seenIn(room: string): Seen {
  const scope = globalThis as unknown as SeenScope
  const { document } = scope
  const boxOf = (element: SeenElement | null | undefined): Box | undefined => {
    if (!element || element.getClientRects().length === 0) return undefined
    const { left, top, width, height } = element.getBoundingClientRect()
    return { left, top, width, height }
  }
  const element = document.querySelector(`#room-${room}`)
  const frame = document.querySelector('#irv-room')
  const shows = frame !== null && scope.getComputedStyle(frame).visibility === 'visible'
  const active = document.activeElement
  const largerNow = (): Seen['larger'] => {
    const rules = [...document.querySelectorAll('style')]
      .map((each) => each.textContent)
      .find((each) => each.startsWith(`#room-${room} :is(.battle-log`))
    const width = /\.scrollable-battle-container \{ width: (\d+)px/.exec(rules ?? '')?.[1]
    const buttons = /\.battle-controls \{ top: (\d+)px/.exec(rules ?? '')?.[1]
    if (width === undefined) return undefined
    return { width: Number(width), ...(buttons && { buttons: Number(buttons) }) }
  }
  const game = active !== null && active === document.querySelector('#irv-room iframe')
  return {
    scene: boxOf(element?.querySelector('.battle')),
    room: boxOf(element),
    flush: Boolean(element?.querySelector('.battle-log .battle-controls')),
    frame: shows ? boxOf(frame) : undefined,
    larger: largerNow(),
    focus: game ? 'game' : element?.contains(active) === true ? 'room' : 'elsewhere',
    line: frame?.className.split(' ').includes('irv-keys') === true,
    muted: scope.BattleSound.muted,
    window: { width: scope.innerWidth, height: scope.innerHeight },
  }
}

export const seen = ({ s, room }: RoomWindow): Promise<Seen> => s.evaluate(seenIn, room)

/** The screens in the frame: both, a game's only one, or Black 2's top one alone; `side` is both
 * beside each other on the scene (#257). */
export type Screens = 1 | 2 | 'top' | 'side'

/** How far a frame reaches under the scene, of `full` width or not. */
function underScene(screens: Screens, full: boolean, flush = false): number {
  if (screens === 2) return 0
  if (flush) return -2
  return full && screens !== 'side' ? 7 : 0
}

/** The place of the larger frame: the column's width, and down to 3 px above the buttons, else to
 * the room's foot. */
function largerPlace({ scene, room, window }: Seen & { scene: Box; room: Box }, larger: Larger) {
  const foot =
    larger.buttons === undefined
      ? Math.min(room.top + room.height, window.height)
      : room.top + larger.buttons - 3
  return [scene.left, scene.top, larger.width, foot - scene.top]
}

type Larger = NonNullable<Seen['larger']>

/** Where today's frame stands. */
function todaysPlace(
  { scene, room, window, flush }: Seen & { scene: Box; room: Box },
  begun: boolean,
  screens: Screens,
) {
  const under = underScene(screens, scene.width >= 640, flush)
  const sceneFoot = scene.top + scene.height + under
  const reaches = begun && screens === 2
  const foot = reaches ? Math.max(sceneFoot, room.top + room.height) : sceneFoot
  return [
    scene.left,
    scene.top,
    Math.min(scene.width, window.width - scene.left),
    Math.min(foot, window.height) - scene.top,
  ]
}

/** Where the frame stands wrong, or none: it stands on the scene, else, for a game of two screens
 * after the lead, down to the room's foot. A game of one screen, as Black 2's top screen alone,
 * reaches as far under the scene as Showdown's buttons leave it (#257, #260). Where the add-on's
 * rule moves the chat and the buttons, it stands as large as the rule says (#268). That rule leaves
 * the buttons their place under every frame but the one of both screens down to the room's foot. */
export function frameFault(now: Seen, begun: boolean, screens: Screens = 2) {
  const { scene, room, frame, larger } = now
  if (scene === undefined || room === undefined || frame === undefined) return 'out of sight'
  const at = { ...now, scene, room }
  const reaches = begun && screens === 2
  if (larger && (larger.buttons === undefined) !== reaches) return 'larger, for other screens'
  const wanted = larger ? largerPlace(at, larger) : todaysPlace(at, begun, screens)
  const got = [frame.left, frame.top, frame.width, frame.height]
  const off = got.map((value, index) => Math.abs(value - (wanted[index] ?? 0)))
  return Math.max(...off) <= 1 ? undefined : `${got.join(' ')}, not ${wanted.join(' ')}`
}

const HOME = 'a.roomtab[href="/"], .maintabbar a[href="/"]'

export const goHome = ({ s }: Pick<RoomWindow, 's'>) => s.locator(HOME).first().click()
export const goBack = ({ s, room }: RoomWindow) =>
  s.locator(`a.roomtab[href="/${room}"]`).first().click()

/** Runs in Showdown's page: the words of the room's buttons whose box crosses the frame's. */
export function crossingFrame(id: string, overlap: (a: Box, b: Box) => number): string[] {
  interface Shown {
    readonly textContent: string
    getBoundingClientRect(): Box
    getClientRects(): { readonly length: number }
  }
  const { document, innerWidth, innerHeight } = globalThis as unknown as {
    document: { querySelectorAll(selector: string): Iterable<Shown> }
    innerWidth: number
    innerHeight: number
  }
  const [frame] = [...document.querySelectorAll('#irv-room')].map((each) =>
    each.getBoundingClientRect(),
  )
  const view = { left: 0, top: 0, width: innerWidth, height: innerHeight }
  const shown = [...document.querySelectorAll(`#room-${id} button`)]
    .filter((each) => each.getClientRects().length > 0)
    .map((each) => ({ text: each.textContent.trim(), box: each.getBoundingClientRect() }))
    .filter(({ box }) => overlap(box, view) > 0)
  if (frame === undefined || shown.length === 0) return ['no frame, or no button of Showdown']
  return shown.flatMap(({ text, box }) => {
    const over = overlap(box, frame)
    return over > 0 ? [`${text} (${over.toFixed(2)} px)`] : []
  })
}

/** `crossingFrame` for the room `id` as Showdown's page runs it, with the measure of an overlap. */
const crossingIn = (id: string) =>
  `(${crossingFrame.toString()})(${JSON.stringify(id)}, ${overlapOf.toString()})`

/** Showdown's buttons in the room, by their words and the overlap, that lie under the frame (#257).
 * One that is scrolled out of the window is in nobody's way. */
export const covered = ({ s, room }: RoomWindow): Promise<string[]> => s.evaluate(crossingIn(room))

/** Runs in Showdown's page: notes whether our frame shows at any of the browser's frames from now
 * on. */
export function watchFrame(): void {
  const scope = globalThis as unknown as {
    irvShowed: boolean
    document: { querySelector(selector: string): unknown }
    getComputedStyle(element: unknown): { visibility: string }
    requestAnimationFrame(look: () => void): void
  }
  scope.irvShowed = false
  const look = () => {
    const frame = scope.document.querySelector('#irv-room')
    if (frame !== null && scope.getComputedStyle(frame).visibility === 'visible') {
      scope.irvShowed = true
    }
    scope.requestAnimationFrame(look)
  }
  look()
}

/** Whether the frame showed since `watchFrame` began to look. */
export const frameShowed = (s: Page): Promise<boolean> =>
  s.evaluate(() => (globalThis as unknown as { irvShowed: boolean }).irvShowed)

/** What the watch saw since its start: the browser's frames with our frame in sight and Showdown's
 * controls under the scene, the buttons that ours lay over then, by the window's height, and the
 * sizes our frame had at those frames. `sizes` holds every size it had in sight, whatever stood
 * under the scene. */
export interface Watched {
  frames: number
  covered: string[]
  boxes: string[]
  sizes: string[]
}

/** Runs in Showdown's page, with `crossingFrame` handed on: looks at each of the browser's frames,
 * after the add-on's own look at it. The words of a request or of a wait tell by their place
 * whether the controls stand under the scene. Skip and Timer alone stand there in the old client's
 * low window too, where both screens lie over them, so they count in a window higher than at the
 * start. */
function watchingButtons(id: string, crossing: () => string[]): void {
  interface Shown {
    getBoundingClientRect(): Box
    getClientRects(): { readonly length: number }
  }
  const scope = globalThis as unknown as {
    irvWatched: Watched
    innerHeight: number
    document: { querySelector(selector: string): Shown | null }
    getComputedStyle(element: Shown): { visibility: string }
    requestAnimationFrame(look: () => void): void
  }
  const { document } = scope
  scope.irvWatched = { frames: 0, covered: [], boxes: [], sizes: [] }
  const low = scope.innerHeight
  const inRoom = (selector: string) => document.querySelector(`#room-${id} ${selector}`)
  const underScene = (): boolean => {
    const scene = inRoom('.battle')?.getBoundingClientRect()
    if (scene === undefined || inRoom('.overlay-controls') !== null) return false
    const words = inRoom('.battle-controls :is(.whatdo, .controls)')
    if (words === null) {
      const button = inRoom('.battle-controls button')
      return scope.innerHeight > low && (button?.getClientRects().length ?? 0) > 0
    }
    return words.getBoundingClientRect().top >= scene.top + scene.height
  }
  const add = (boxes: string[], frame: Shown) => {
    const { width, height } = frame.getBoundingClientRect()
    const box = `${String(Math.round(width))} x ${String(Math.round(height))}`
    if (!boxes.includes(box)) boxes.push(box)
  }
  const note = (frame: Shown) => {
    const watched = scope.irvWatched
    add(watched.sizes, frame)
    if (!underScene()) return
    watched.frames += 1
    for (const text of crossing()) watched.covered.push(`${String(scope.innerHeight)}: ${text}`)
    add(watched.boxes, frame)
  }
  const look = () => {
    const frame = document.querySelector('#irv-room')
    if (frame !== null && scope.getComputedStyle(frame).visibility === 'visible') note(frame)
    scope.requestAnimationFrame(look)
  }
  scope.requestAnimationFrame(look)
}

/** Watches Showdown's buttons under our frame from now on; once per page. */
export const watchButtons = ({ s, room }: RoomWindow) =>
  s.evaluate(`(${watchingButtons.toString()})(${JSON.stringify(room)}, () => ${crossingIn(room)})`)

/** What `watchButtons` saw since the last call. */
export const buttonsWatched = ({ s }: Pick<RoomWindow, 's'>): Promise<Watched> =>
  s.evaluate(() => {
    const scope = globalThis as unknown as { irvWatched: Watched }
    const saw = scope.irvWatched
    scope.irvWatched = { frames: 0, covered: [], boxes: [], sizes: [] }
    return saw
  })

/** Runs in the frame's page: how many animation frames the browser gives it from now on. */
function countFrames(): void {
  const scope = globalThis as unknown as {
    irvFrames: number
    requestAnimationFrame(look: () => void): void
  }
  scope.irvFrames = 0
  const look = () => {
    scope.irvFrames += 1
    scope.requestAnimationFrame(look)
  }
  scope.requestAnimationFrame(look)
}

/** The animation frames that the browser gives the page `game` in `ms`. The core of Black 2 runs on
 * them in Chromium. Firefox gives a hidden frame one a second, and runs the core all the same. */
export async function framesIn(game: FrameLocator, ms: number): Promise<number> {
  const page = game.locator('html')
  await page.evaluate(countFrames)
  // A page that gets no animation frame still runs its timers.
  return page.evaluate(
    (_, wait) =>
      new Promise<number>((resolve) => {
        const scope = globalThis as unknown as { irvFrames: number }
        setTimeout(() => {
          resolve(scope.irvFrames)
        }, wait)
      }),
    ms,
  )
}

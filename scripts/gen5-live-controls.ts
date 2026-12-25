// EmulatorJS's own controls in every live run (#196, H4 of step 4; #199: a simulated run stood
// still on 13 December 2026 for the same reason). On a player narrower than 576 px, EmulatorJS
// shows its control bar as a box over the lower screen's middle: a mouse move near the window's
// bottom or a click on the player shows it for 3 s, and it stays while the emulator is paused. A
// press that meets the box's play button pauses the game, and every wait on the game's frames then
// waits for ever. The page keeps the bar away in live play (#230), so a bar that shows is a miss of
// the run. Each tap here still closes it after its move, presses only when the game's
// canvas lies under the point, and each wait on frames notices a still emulator: it closes
// EmulatorJS's controls and plays on once, with the reason in the log, and stops with the reason
// when the frames stay still. The keys wait on frames the same way, so the simulated and the
// practice runs, single and double, press and wait through this module alone.
import type { Gen5Global } from '../src/gen5/hook.ts'
import { BUTTON, type Button } from '../src/gen5/macro.ts'
import { pointOf, type Tap } from './gen5-live-keys.ts'
import {
  type GamePage,
  KEY_FRAMES,
  livePage,
  LOOK_MS,
  type Point,
  SCREEN_FRAMES,
  TOUCH_FRAMES,
} from './gen5-live-page.ts'
import { log } from './gen5-page.ts'

/** How long a key is held, in wall time: a few frames at the machine's pace. */
const PRESS_MS = 120

/** How long the frames may stand still before the run looks at EmulatorJS's controls. */
const STALL_MS = 60_000

/** What of EmulatorJS's own stood in the game's way. */
type Found = 'paused' | 'bar' | 'popup' | 'context'

const FOUND: Record<Found, { said: string; done: string }> = {
  paused: { said: 'the emulator was paused', done: 'played on' },
  bar: { said: 'its control bar shown', done: 'closed the bar' },
  popup: { said: 'a popup of its own open', done: 'closed the popup' },
  context: { said: 'its context menu open', done: 'closed the context menu' },
}

/** EmulatorJS's player as the page holds it; the scripts compile without the DOM types. */
interface PlayerScope {
  EJS_emulator?: {
    started?: boolean
    paused?: boolean
    play?: () => void
    isPopupOpen?: () => boolean
    closePopup?: () => void
    menu?: { close?: () => void }
    elements?: {
      menu?: { classList: { contains(name: string): boolean } }
      contextmenu?: { style: { display: string } }
    }
  }
}

/** In the page: what of EmulatorJS's controls stands open, each closed and the game played on. */
function closeInPage(): Found[] {
  const player = (globalThis as unknown as PlayerScope).EJS_emulator
  if (player?.started !== true) return []
  const found: Found[] = []
  const open = (name: Found, is: boolean, close: () => void) => {
    if (!is) return
    found.push(name)
    close()
  }
  const { menu, contextmenu } = player.elements ?? {}
  open('paused', player.paused === true, () => player.play?.())
  open('bar', menu?.classList.contains('ejs_menu_bar_hidden') === false, () =>
    player.menu?.close?.(),
  )
  open('popup', player.isPopupOpen?.() === true, () => player.closePopup?.())
  open('context', contextmenu?.style.display === 'block', () => {
    if (contextmenu) contextmenu.style.display = 'none'
  })
  return found
}

/** The bars that showed over the game. Live play keeps the bar away (#230), so each one a run
 * meets after a move or a press is a miss; the summary takes them. */
const barMisses: string[] = []

export const takeBarMisses = (): string[] => barMisses.splice(0)

/** Counts the bar among `found` as a miss, named after `where` it showed. */
function barMissed(found: readonly Found[], where: string): void {
  if (found.includes('bar')) barMisses.push(`${where}: EmulatorJS's control bar showed`)
}

/** Closes EmulatorJS's open controls and plays on; gives what stood open. */
export const clearControls = (p: GamePage): Promise<Found[]> => p.evaluate(closeInPage)

const said = (found: readonly Found[]) => found.map((one) => FOUND[one].said).join(', ')
const done = (found: readonly Found[]) => found.map((one) => FOUND[one].done).join(' and ')

/** Closes EmulatorJS's controls and logs why, when any stood open. */
export async function recoverControls(p: GamePage, why: string): Promise<void> {
  const found = await clearControls(p)
  if (found.length > 0) log(`EmulatorJS: ${said(found)}; ${done(found)} (${why})`)
}

/** How often a still emulator was played on in this run, in every wait together. */
let playedOn = 0

/** The summary's line for it: no miss, since the run went on. */
export const playedOnLine = () => `played on after a still emulator: ${String(playedOn)}`

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`

/** A watch over the game's frames: once they stood still STALL_MS, it plays on and logs why;
 * when they stand still again, or nothing of EmulatorJS's stood open, it throws the reason. */
export function stallWatch(p: GamePage, stallMs = STALL_MS) {
  let last = -1
  let since = Date.now()
  let played = false
  return {
    async look(frame: number): Promise<void> {
      if (frame !== last) {
        last = frame
        since = Date.now()
        return
      }
      const still = Date.now() - since
      if (still < stallMs) return
      const found = await clearControls(p)
      const after = played ? ' after it was played on' : ''
      if (played || found.length === 0) {
        const why = found.length === 0 ? ' with its controls closed' : `: ${said(found)}`
        throw new Error(`the emulator played no frame for ${seconds(still)}${after}${why}`)
      }
      log(`EmulatorJS: ${said(found)}; ${done(found)} (no frame for ${seconds(still)})`)
      played = true
      playedOn += 1
      since = Date.now()
    },
  }
}

/** Waits until the game played `n` frames more; throws when they stand still (stallWatch). Every
 * wait of a live run on frames goes through here. */
export async function waitFrames(p: GamePage, n: number, stallMs = STALL_MS): Promise<void> {
  const live = livePage(p)
  const watch = stallWatch(p, stallMs)
  const end = (await live.frames()) + n
  for (let frame = await live.frames(); frame < end; frame = await live.frames()) {
    await watch.look(frame)
    await new Promise((resolve) => setTimeout(resolve, LOOK_MS))
  }
}

/** What lies under a point: the game's canvas or another element, as `tag.class`. */
interface Under {
  readonly game: boolean
  readonly name: string
}
interface PointScope {
  document: {
    elementFromPoint(
      x: number,
      y: number,
    ): { tagName: string; className: string; closest(selector: string): unknown } | null
  }
}

/** What `underInPage` names at a point outside the window; it runs in the page, so it holds the
 * word itself. */
const NOTHING = 'nothing'

/** In the page: the element at the point, and whether it is the game's canvas. */
function underInPage([x, y]: readonly [number, number]): Under {
  const found = (globalThis as unknown as PointScope).document.elementFromPoint(x, y)
  if (found === null) return { game: false, name: 'nothing' }
  const game = found.tagName === 'CANVAS' && found.closest('#game') !== null
  return { game, name: `${found.tagName.toLowerCase()}.${found.className}` }
}

/** What lies under the window's point `at`; a game in a frame can lie under the page around it. */
async function underAt(p: GamePage, at: Point): Promise<Under> {
  const inside = (await p.inside?.(at)) ?? at
  if (typeof inside === 'string') return { game: false, name: inside }
  return p.evaluate(underInPage, [inside.x, inside.y] as const)
}

/** What a pick's taps did: a line per tap, and the element that covered the point of the tap that
 * was not pressed (the taps ended there). */
export interface Tapped {
  readonly hits: string[]
  readonly covered?: string | undefined
}

/** What a pick's input pressed, and the element in the way when a tap could not be pressed. */
export interface Input {
  readonly by: string
  readonly covered?: string | undefined
}

/** Why a tap was not pressed, from the element at its point: none is there outside the window. */
export const inTheWay = (covered: string) =>
  covered === NOTHING ? 'its point lies outside the window' : `${covered} lies over the canvas`

/** The miss for a pick whose tap another element covered: the pick stops there and goes to its
 * retry. */
export const coveredMiss = (name: string, covered: string) =>
  `${name}: a tap was not pressed, ${inTheWay(covered)}; keys once more`

/** The canvas as `evaluate` hands it; the scripts compile without the DOM types. */
interface ScrollsIntoView {
  scrollIntoView(options: { block: 'end' }): void
}

/** Scrolls the game's foot into the window: the run's window is lower than the page. A game in a
 * frame shows whole. */
export async function showLower(p: GamePage): Promise<void> {
  if (p.inside !== undefined) return
  await p
    .locator('#game canvas')
    .first()
    .evaluate((canvas) => {
      ;(canvas as unknown as ScrollsIntoView).scrollIntoView({ block: 'end' })
    })
}

/** The last click can bring the bar up too, after the tap's own look. */
async function lookForBar(p: GamePage, last: Tap | undefined): Promise<void> {
  if (last) barMissed(await clearControls(p), `after ${last.name}`)
}

/** Taps each button alone: the move, EmulatorJS's controls closed, then a press held for
 * TOUCH_FRAMES when the game's canvas lies under the point. Gives one line per tap; a tap whose
 * point another element covers is not pressed, and the taps end there. `opened` runs after the
 * first tap's screen. */
export async function tapPick(
  p: GamePage,
  taps: readonly Tap[],
  opened?: () => Promise<void>,
): Promise<Tapped> {
  const hits: string[] = []
  for (const [i, tap] of taps.entries()) {
    const at = await pointOf(p, tap)
    await p.mouse.move(at.x, at.y)
    const found = await clearControls(p)
    if (found.some((one) => one !== 'bar')) log(`EmulatorJS: ${said(found)}; ${done(found)}`)
    const under = await underAt(p, at)
    if (!under.game) {
      hits.push(`${tap.name} not pressed: ${inTheWay(under.name)}`)
      return { hits, covered: under.name }
    }
    barMissed(found, tap.name)
    const closed = found.includes('bar') ? " after closing EmulatorJS's control bar" : ''
    hits.push(`${tap.name} on ${under.name}${closed}`)
    await p.mouse.down()
    await waitFrames(p, TOUCH_FRAMES)
    await p.mouse.up()
    await waitFrames(p, i < taps.length - 1 ? SCREEN_FRAMES : KEY_FRAMES)
    if (i === 0 && taps.length > 1 && opened) await opened()
  }
  await lookForBar(p, taps.at(-1))
  return { hits }
}

/** Presses `keys` one at a time; `opened` runs once the first A opened the next screen. */
export async function pressKeys(
  p: GamePage,
  keys: readonly Button[],
  opened?: () => Promise<void>,
): Promise<void> {
  let first = true
  for (const [i, key] of keys.entries()) {
    await p.evaluate(
      ([button, ms]) => {
        ;(globalThis as unknown as Gen5Global).gen5.press(button, ms)
      },
      [BUTTON[key], PRESS_MS] as const,
    )
    const screen = key === 'A' && i < keys.length - 1
    await waitFrames(p, screen ? SCREEN_FRAMES : KEY_FRAMES)
    if (screen && first && opened) await opened()
    if (screen) first = false
  }
}

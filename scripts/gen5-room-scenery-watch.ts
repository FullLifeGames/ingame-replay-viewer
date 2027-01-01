// What the run with the sceneries sees of our frame in Showdown's battle room (#273): a look at the
// page every few milliseconds while a picture walk runs (gen5-room-scenery-verdict.ts judges them),
// the core's picture at each moment the cover goes, the last word to the core's speed cap, and the
// rows of the browser's store beside the kept game file. It also holds the page's animation frames
// back, as a tab in the background does, for Playwright keeps every page in the foreground. The game's own
// loop does not wait for those frames under the cover, so a hidden tab may hold more than this.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Gen5Hook } from '../src/gen5/hook.ts'
import { LISTED } from '../src/web/gen5/scenery-words.ts'
import { KEPT_DATABASE, picturesRow } from '../src/web/kept-name.ts'
import type { Look } from './gen5-room-scenery-verdict.ts'
import type { RoomGame } from './live-room-game.ts'

const EVERY_MS = 25
const GAME = 'black2'
/** The places by their first looks, in the order of the panel's list, which the walk follows. */
export const PLACE_NAMES: readonly string[] = LISTED

interface Shot {
  readonly scenery: string
  readonly png: string
}

interface Element {
  hidden: boolean
  readonly style: { backgroundImage: string }
  closest(selector: string): { querySelector(selector: string): { value: string } } | null
}

/** What the watch uses of the page; the scripts compile without the DOM types. */
interface WatchScope {
  gen5: Pick<Gen5Hook, 'frames' | 'live' | 'screenshot' | 'runReport'>
  EJS_emulator?: { gameManager?: { toggleFastForward(on: number): void } }
  document: {
    querySelector(selector: string): Element | null
    querySelectorAll(selector: string): Iterable<Element>
    addEventListener(type: string, heard: (event: { target: Element }) => void, way: true): void
  }
  MutationObserver: new (heard: () => void) => {
    observe(on: Element | null, what: { attributeFilter: string[] }): void
  }
  irvSceneries?: {
    looks: Look[]
    shots: Shot[]
    /** The last word to the core's fast-forward: 1 without the cap, 0 with it. */
    fast: number | undefined
    /** The most frames that the page's hook missed between two looks while a walk ran. */
    jump: number
  }
  requestAnimationFrame: (then: (at: number) => void) => number
  setTimeout: (then: () => void, ms?: number) => number
}

/** Runs in the frame, once per page: starts the looks. */
function watchIn(every: number): void {
  const scope = globalThis as unknown as WatchScope
  if (scope.irvSceneries !== undefined) return
  const seen: NonNullable<WatchScope['irvSceneries']> = {
    looks: [],
    shots: [],
    fast: undefined,
    jump: 0,
  }
  scope.irvSceneries = seen
  const { document } = scope
  const cover = document.querySelector('#cover')
  const count = (part: string) => [...document.querySelectorAll(`#room-sceneries ${part}`)].length
  const played = () => {
    const now = scope.gen5.live?.progress()
    if (now === undefined) return { walks: false, scenery: '', changing: false, builds: 0 }
    const { pictures = false, scenery = '', changing = false, builds } = now
    return { walks: pictures, scenery, changing, builds }
  }
  const look = (pressed = false) => {
    const next: Look = {
      at: performance.now(),
      frames: scope.gen5.frames(),
      tiles: count('.sceneries-picture') - count('.sceneries-empty'),
      cover: cover?.hidden === false,
      ...played(),
      ...(pressed && { pressed }),
    }
    const last = seen.looks.at(-1)
    const keys = ['tiles', 'cover', 'walks', 'scenery', 'changing', 'builds'] as const
    if (pressed || last === undefined || keys.some((key) => last[key] !== next[key]))
      seen.looks.push(next)
  }
  setInterval(look, every)
  document.addEventListener(
    'click',
    ({ target }) => {
      if (target.closest('.sceneries-top') !== null) look(true)
    },
    true,
  )
  new scope.MutationObserver(() => {
    if (cover?.hidden !== true) return
    look()
    const scenery = seen.looks.at(-1)?.scenery ?? ''
    void scope.gen5.screenshot().then((png) => seen.shots.push({ scenery, png }))
  }).observe(cover, { attributeFilter: ['hidden'] })
  const core = scope.EJS_emulator?.gameManager
  if (core === undefined) return
  const own = core.toggleFastForward.bind(core)
  core.toggleFastForward = (on) => {
    seen.fast = on
    own(on)
  }
}

/** Runs in the frame after `watchIn`: counts the frames that the page's hook missed in a walk. */
function jumpsIn(): void {
  const scope = globalThis as unknown as WatchScope
  const seen = scope.irvSceneries
  if (seen === undefined) return
  // The browser's own, so `holdIn` neither stops this loop nor counts it as the page's.
  const frame = scope.requestAnimationFrame.bind(scope)
  let { jumps } = scope.gen5.runReport()
  const jumped = () => {
    const now = scope.gen5.runReport().jumps
    if (seen.looks.at(-1)?.walks === true) seen.jump = Math.max(seen.jump, now - jumps)
    jumps = now
    frame(jumped)
  }
  jumped()
}

export async function startWatch({ frame }: RoomGame): Promise<void> {
  await frame.evaluate(watchIn, EVERY_MS)
  await frame.evaluate(jumpsIn)
}

/** The looks since the last call, with the one that stood before them. */
export const takeLooks = ({ frame }: RoomGame): Promise<Look[]> =>
  frame.evaluate(() => {
    const seen = (globalThis as unknown as WatchScope).irvSceneries
    return seen?.looks.splice(0, Math.max(0, seen.looks.length - 1)).concat(seen.looks) ?? []
  })

/** The most frames in a row that the page's hook missed during the walks since the last call: a pose
 * lasts eight, so a walk must see it in time. No less than the real count, since it adds up what
 * the hook missed between two animation frames. */
export const takeJump = ({ frame }: RoomGame): Promise<number> =>
  frame.evaluate(() => {
    const seen = (globalThis as unknown as WatchScope).irvSceneries
    const jump = seen?.jump ?? 0
    if (seen !== undefined) seen.jump = 0
    return jump
  })

/** Whether the core runs with its speed cap, by the last word to it. */
export const isCapped = ({ frame }: RoomGame): Promise<boolean> =>
  frame.evaluate(() => (globalThis as unknown as WatchScope).irvSceneries?.fast === 0)

/** Writes the core's pictures of the moments at which the cover went, named by `name`. */
export async function saveLifts({ frame }: RoomGame, dir: string, name: string): Promise<void> {
  const shots = await frame.evaluate(
    () => (globalThis as unknown as WatchScope).irvSceneries?.shots.splice(0) ?? [],
  )
  for (const [at, { scenery, png }] of shots.entries()) {
    const file = `${name}-lift-${String(at + 1)}-${scenery}.png`
    writeFileSync(join(dir, file), Buffer.from(png, 'base64'))
  }
}

/** The places whose tile shows a picture. */
export const filledTiles = ({ frame }: RoomGame): Promise<string[]> =>
  frame.evaluate(() => {
    const { document } = globalThis as unknown as WatchScope
    const pictures = [...document.querySelectorAll('#room-sceneries .sceneries-picture')]
    return pictures
      .filter(({ style }) => style.backgroundImage !== '')
      .map((each) => each.closest('label')?.querySelector('input').value ?? '')
  })

/** The parts of IndexedDB that the reads touch. */
interface Request<T> {
  result: T
  onsuccess: () => void
  onerror: () => void
}
interface Store {
  get(key: string): Request<unknown>
  getKey(key: string): Request<unknown>
  put(value: unknown, key: string): unknown
}
interface Database {
  transaction(name: string, mode: string): { objectStore(name: string): Store }
  close(): void
}
interface StoreScope {
  indexedDB: { open(name: string, version: number): Request<Database> }
}

/** Runs in the frame: the two rows of the game, the pictures in base64. */
async function rowsIn([name, game, row]: readonly [string, string, string]) {
  const ended = <T>(request: Request<T>) =>
    new Promise<T>((resolve, reject) => {
      request.onsuccess = () => {
        resolve(request.result)
      }
      request.onerror = () => {
        reject(new Error('the store did not answer'))
      }
    })
  const db = await ended((globalThis as unknown as StoreScope).indexedDB.open(name, 1))
  const store = db.transaction('files', 'readonly').objectStore('files')
  const [file, found] = await Promise.all([ended(store.getKey(game)), ended(store.get(row))])
  db.close()
  const { pictures = {} } = (found ?? {}) as { pictures?: Record<string, Uint8Array> }
  return {
    file: file !== undefined,
    row: found !== undefined,
    pictures: Object.entries(pictures).map(([place, png]) => {
      const base64 = btoa(Array.from(png, (byte) => String.fromCharCode(byte)).join(''))
      return { place, base64 }
    }),
  }
}

/** The kept rows: whether the game file's stands, and each place's picture. */
export async function keptRows({ frame }: RoomGame) {
  const names = [KEPT_DATABASE, GAME, picturesRow(GAME)] as const
  const { file, row, pictures } = await frame.evaluate(rowsIn, names)
  return {
    file,
    row,
    pictures: pictures.map(({ place, base64 }) => {
      const png = Buffer.from(base64, 'base64')
      return { place, png, hash: createHash('sha256').update(png).digest('hex') }
    }),
  }
}
export type KeptRows = Awaited<ReturnType<typeof keptRows>>

/** Writes each picture as `<number>-<place>.png` into `dir`, in the order of the places. */
export function savePictures({ pictures }: KeptRows, dir: string): void {
  mkdirSync(dir, { recursive: true })
  for (const { place, png } of pictures) {
    const number = String(PLACE_NAMES.indexOf(place) + 1).padStart(2, '0')
    writeFileSync(join(dir, `${number}-${place}.png`), png)
  }
}

/** Runs in the frame: puts a row of pictures into the store, as if one were left of another file. */
function plantIn([name, row, place]: readonly [string, string, string]): Promise<void> {
  return new Promise((resolve, reject) => {
    const opened = (globalThis as unknown as StoreScope).indexedDB.open(name, 1)
    opened.onerror = () => {
      reject(new Error('the store did not open'))
    }
    opened.onsuccess = () => {
      const store = opened.result.transaction('files', 'readwrite').objectStore('files')
      const start = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      store.put({ version: 1, pictures: { [place]: start } }, row)
      const done = store.get(row)
      done.onsuccess = () => {
        opened.result.close()
        resolve()
      }
    }
  })
}

/** Leaves a row of pictures with no game file beside it, before the player picks one. */
export const plantRow = ({ frame }: RoomGame): Promise<void> =>
  frame.evaluate(plantIn, [KEPT_DATABASE, picturesRow(GAME), PLACE_NAMES[0] ?? ''] as const)

/** Runs in the frame: for `ms` no animation frame comes and no timer set now ends within a second,
 * as in a tab behind another one. */
function holdIn(ms: number): Promise<{ asked: number; timers: number; frames: number }> {
  const scope = globalThis as unknown as WatchScope
  const [frame, timer] = [scope.requestAnimationFrame, scope.setTimeout]
  const held: ((at: number) => void)[] = []
  let timers = 0
  const from = scope.gen5.frames()
  scope.requestAnimationFrame = (then) => held.push(then)
  scope.setTimeout = (then, wait = 0) => {
    if (wait < 1000) timers += 1
    return timer(then, Math.max(wait, 1000))
  }
  return new Promise((resolve) => {
    timer(() => {
      scope.requestAnimationFrame = frame
      scope.setTimeout = timer
      resolve({ asked: held.length, timers, frames: scope.gen5.frames() - from })
      for (const then of held) frame(then)
    }, ms)
  })
}

/** Gives how many animation frames the page asked for, how many of its timers ended later for it, and
 * how many frames the game played meanwhile. */
export const background = ({ frame }: RoomGame, ms: number) => frame.evaluate(holdIn, ms)

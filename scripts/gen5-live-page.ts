// The Gen 5 page at `?live=1` seen from the live run (#177): its live hook through Playwright, the
// count of the emulated frames, the core's frames saved under a folder the run names (never in the
// tracked tree, ADR 0002), and both parties read from main RAM at a menu and compared with the
// request and the backend. The keys, the taps and the waits on frames are in
// gen5-live-controls.ts. The layouts and symbols come from build/gen5/bw2.json; the log names
// Pokémon by species and prints no number of the file.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import { baseSpecie, nameOfNumber } from '../src/gen5/backend/names.ts'
import { clientOf } from '../src/gen5/backend/slots.ts'
import { clientCon, fieldOf, monById, partyMons, waitingServer } from '../src/gen5/battle-mons.ts'
import type { BattleNumbers, Bw2Numbers, StructLayout } from '../src/gen5/bw2-numbers.ts'
import type { Gen5Global, LiveProgress } from '../src/gen5/hook.ts'
import type { LiveChoice } from '../src/live/choice.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import type { ReadRam } from '../src/gen5/ram-check.ts'
import { hook } from './gen5-moment-follow.ts'
import { log } from './gen5-page.ts'

/** Frames after a key, after an A or a tap that may open the next screen, and the frames a touch
 * is held (the spike's, #175). */
export const KEY_FRAMES = 30
export const SCREEN_FRAMES = 150
export const TOUCH_FRAMES = 10
/** Wall time between two looks at the page. */
export const LOOK_MS = 100

/** A point in the browser's window, in CSS pixels. */
export interface Point {
  readonly x: number
  readonly y: number
}

/** The game's page as the runs read and press it: a tab of its own, or a frame in another page
 * (#247), where the mouse stays the window's. */
export interface GamePage extends Pick<Page, 'evaluate' | 'locator' | 'mouse'> {
  /** In a frame: the window's point `at` as the frame counts it, or the element of the page around
   * the frame that lies over it, as `tag.class`. */
  inside?(at: Point): Promise<Point | string>
}

/** The page's live hook and the emulator's frames, from the run. */
export const livePage = (page: GamePage) => ({
  progress: (): Promise<LiveProgress | undefined> =>
    page.evaluate(() => (globalThis as unknown as Gen5Global).gen5.live?.progress()),
  choices: (): Promise<readonly LiveChoice[]> =>
    page.evaluate(() => (globalThis as unknown as Gen5Global).gen5.live?.choices() ?? []),
  receive: (room: string, text: string) =>
    page.evaluate(
      ([r, t]) => {
        ;(globalThis as unknown as Gen5Global).gen5.live?.receive(r, t)
      },
      [room, text] as const,
    ),
  answered: (press: number, refusal: string) =>
    page.evaluate(
      ([p, r]) => {
        ;(globalThis as unknown as Gen5Global).gen5.live?.answered(p, r)
      },
      [press, refusal] as const,
    ),
  frames: (): Promise<number> =>
    page.evaluate(() => (globalThis as unknown as Gen5Global).gen5.frames()),
  status: async () => (await page.locator('#status').textContent()) ?? '',
})

/** Wall time the core may take over a picture. EmulatorJS waits without an end for its file, and a
 * paused core writes none (#185). */
const SHOT_MS = 20_000

/** Saves the core's frame as `<name>.png` in `dir`, at the game's own size; logs a frame that the
 * core did not write within `ms`. */
export async function shot(page: GamePage, dir: string, name: string, ms = SHOT_MS): Promise<void> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(resolve, ms, undefined)
  })
  const taken = page.evaluate(() => (globalThis as unknown as Gen5Global).gen5.screenshot())
  const base64 = await Promise.race([taken, late])
  clearTimeout(timer)
  if (base64 === undefined) log(`no picture ${name}: the core wrote none in ${String(ms)} ms`)
  else if (base64 !== '') writeFileSync(join(dir, `${name}.png`), Buffer.from(base64, 'base64'))
}

/** A reader over a copy of main RAM. */
export async function ramOf(page: GamePage): Promise<{ ram: Uint8Array; read: ReadRam }> {
  const base64 = await hook(page).readBytes(MAIN_RAM_START, MAIN_RAM_SIZE)
  const ram = new Uint8Array(Buffer.from(base64, 'base64'))
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength)
  const read: ReadRam = (address, width) => {
    const at = address - MAIN_RAM_START
    if (width === 1) return view.getUint8(at)
    return width === 2 ? view.getUint16(at, true) : view.getUint32(at, true)
  }
  return { ram, read }
}

/** What the run compares a menu's parties with: the near species in the request's order, and
 * both parties' mon IDs as the backend's battle state holds them. */
export interface Orders {
  readonly request: readonly string[]
  readonly near: readonly number[]
  readonly far: readonly number[]
}

const same = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((one, i) => one === b[i])

const speciesOf = (num: number) => baseSpecie(nameOfNumber('species', num) ?? '?').name

/** Both parties read from main RAM against `orders`: the near one by species against the
 * request and by mon ID against the backend, the far one by mon ID against the backend. Finds
 * the battle's one server at the first call and keeps it in `at`. */
export async function partyCheck(
  page: GamePage,
  numbers: Bw2Numbers,
  orders: Orders,
  at: { server?: number },
): Promise<{ line: string; ok: boolean }> {
  const { ram, read } = await ramOf(page)
  at.server ??= waitingServer(ram, numbers)
  const { single } = numbers.battle
  const { server } = at
  const mons = (side: 'near' | 'far') =>
    partyMons(read, server, numbers.battle, clientOf(single, side))
  const near = mons('near')
  const far = mons('far')
  const nearNames = near.map(({ species }) => speciesOf(species))
  const checks = {
    'near as the request': same(nearNames, orders.request),
    'near as the backend': same(
      near.map(({ monId }) => monId),
      orders.near,
    ),
    'far as the backend': same(
      far.map(({ monId }) => monId),
      orders.far,
    ),
  }
  const failed = Object.entries(checks).flatMap(([name, ok]) => (ok ? [] : [name]))
  const farNames = far.map(({ species }) => speciesOf(species)).join(', ')
  const verdict =
    failed.length === 0
      ? 'both as the request and the backend'
      : `not ${failed.join(', not ')}; the request has ${orders.request.join(', ')}`
  return {
    line: `near ${nearNames.join(', ')}; far ${farNames}; ${verdict}`,
    ok: failed.length === 0,
  }
}

/** A move slot as Black 2's menu holds it: the move by number, its PP and its most PP. */
export interface HeldMove {
  readonly move: number
  readonly pp: number
  readonly maxPp: number
}

/** The moves in use of the BattleMon at `address`, as many as its count says. */
export function slotsOf(
  read: ReadRam,
  address: number,
  { mon, moveWork }: Pick<BattleNumbers, 'mon' | 'moveWork'>,
): HeldMove[] {
  const valueOf = (layout: StructLayout, base: number, field: string): number => {
    const { offset, size } = fieldOf(layout, field, 'BattleMon')
    return read(base + offset, size === 1 || size === 2 ? size : 4)
  }
  const first = address + fieldOf(mon, 'moves', 'BattleMon').offset
  return Array.from({ length: valueOf(mon, address, 'moveCount') }, (_, slot) => {
    const at = first + slot * moveWork.size
    return {
      move: valueOf(moveWork, at, 'surface.id'),
      pp: valueOf(moveWork, at, 'surface.pp'),
      maxPp: valueOf(moveWork, at, 'surface.maxPP'),
    }
  })
}

/** Whether the BattleMon at `address` turned into another one since it came in. */
export function transformedAt(
  read: ReadRam,
  address: number,
  { mon }: Pick<BattleNumbers, 'mon'>,
): boolean {
  const { offset, size, bit = 0, bits = 1 } = fieldOf(mon, 'core.transformed', 'BattleMon')
  const word = read(address + offset, size === 1 || size === 2 ? size : 4)
  return ((word >>> bit) & ((1 << bits) - 1)) !== 0
}

/** The clients' copies of the Pokémon `monIds`, read from main RAM while a turn's menu waits:
 * whether each turned into another one, and the moves it holds in use. */
export async function clientMons(page: Page, numbers: Bw2Numbers, monIds: readonly number[]) {
  const { ram, read } = await ramOf(page)
  const con = clientCon(read, waitingServer(ram, numbers), numbers.battle)
  return monIds.map((monId) => {
    const address = monById(read, con, numbers.battle, monId)
    if (address === undefined) throw new Error('the battle does not keep one of its Pokémon')
    const moves = slotsOf(read, address, numbers.battle).map(({ move }) => move)
    return { transformed: transformedAt(read, address, numbers.battle), moves }
  })
}

/** The moves that the clients' copy of the Pokémon `monId` holds in use, read from main RAM while
 * a turn's menu waits. */
export async function menuSlots(page: Page, numbers: Bw2Numbers, monId: number) {
  const { ram, read } = await ramOf(page)
  const con = clientCon(read, waitingServer(ram, numbers), numbers.battle)
  const address = monById(read, con, numbers.battle, monId)
  if (address === undefined) throw new Error('the battle does not keep the Pokémon in place')
  return slotsOf(read, address, numbers.battle)
}

/** The list beside the game as the page shows it: the heading, the rows and the rows of its closed
 * part, each as one text. A column the page hides gives no list. */
export const pageList = (page: Page) =>
  page.evaluate(() => {
    interface Found {
      readonly hidden: boolean
      readonly textContent: string | null
    }
    const { document } = globalThis as unknown as {
      document: {
        querySelector(selector: string): Found | null
        querySelectorAll(selector: string): Iterable<Found>
      }
    }
    if (document.querySelector('#beside')?.hidden !== false) return undefined
    const texts = (selector: string) =>
      Array.from(document.querySelectorAll(selector), (item) => item.textContent ?? '')
    return {
      heading: document.querySelector('#not-shown')?.textContent ?? '',
      rows: texts('#not-shown-rows li'),
      apart: texts('#not-shown-apart-rows li'),
    }
  })

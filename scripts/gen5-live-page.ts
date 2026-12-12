// The Gen 5 page at `?live=1` seen from the live run (#177): its live hook through Playwright, the
// emulated frames, the player's keys and taps, the core's frames saved under a folder the run
// names (never in the tracked tree, ADR 0002), and both parties read from main RAM at a menu and
// compared with the request and the backend. The layouts and symbols come from
// build/gen5/bw2.json; the log names Pokémon by species and prints no number of the file.
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import { baseSpecie, nameOfNumber } from '../src/gen5/backend/names.ts'
import { clientOf } from '../src/gen5/backend/slots.ts'
import { findServers, partyMons } from '../src/gen5/battle-mons.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import type { Gen5Global, LiveChoice, LiveProgress } from '../src/gen5/hook.ts'
import { BUTTON, type Button } from '../src/gen5/macro.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import type { ReadRam } from '../src/gen5/ram-check.ts'
import { hitAt, type Tap } from './gen5-live-keys.ts'
import { hook } from './gen5-moment-follow.ts'

/** How long a key is held, in wall time: a few frames at the machine's pace. */
const PRESS_MS = 120
/** Frames after a key, after an A or a tap that may open the next screen, and the frames a touch
 * is held (the spike's, #175). */
export const KEY_FRAMES = 30
export const SCREEN_FRAMES = 150
export const TOUCH_FRAMES = 10
/** Wall time between two looks at the page. */
export const LOOK_MS = 100

/** The page's live hook and the emulator's frames, from the run. */
export const livePage = (page: Page) => ({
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

/** Waits until the emulator played `n` frames more. */
export async function waitFrames(page: Page, n: number): Promise<void> {
  const live = livePage(page)
  const start = await live.frames()
  while ((await live.frames()) < start + n) await new Promise((r) => setTimeout(r, LOOK_MS))
}

/** Saves the core's frame as `<name>.png` in `dir`, at the game's own size. */
export async function shot(page: Page, dir: string, name: string): Promise<void> {
  const base64 = await page.evaluate(() => (globalThis as unknown as Gen5Global).gen5.screenshot())
  if (base64 !== '') writeFileSync(join(dir, `${name}.png`), Buffer.from(base64, 'base64'))
}

/** Presses `keys` one at a time; `opened` runs once the first A opened the next screen. */
export async function pressKeys(
  page: Page,
  keys: readonly Button[],
  opened?: () => Promise<void>,
): Promise<void> {
  let first = true
  for (const [i, key] of keys.entries()) {
    await page.evaluate(
      ([button, ms]) => {
        ;(globalThis as unknown as Gen5Global).gen5.press(button, ms)
      },
      [BUTTON[key], PRESS_MS] as const,
    )
    const screen = key === 'A' && i < keys.length - 1
    await waitFrames(page, screen ? SCREEN_FRAMES : KEY_FRAMES)
    if (screen && first && opened) await opened()
    if (screen) first = false
  }
}

/** Touches each button alone, held while the emulator plays TOUCH_FRAMES; `opened` runs after the
 * first tap's screen. Gives the element under each tap. */
export async function tapAll(
  page: Page,
  taps: readonly Tap[],
  opened?: () => Promise<void>,
): Promise<string[]> {
  const hits: string[] = []
  for (const [i, tap] of taps.entries()) {
    hits.push(`${tap.name} on ${await hitAt(page, tap)}`)
    await page.mouse.down()
    await waitFrames(page, TOUCH_FRAMES)
    await page.mouse.up()
    await waitFrames(page, i < taps.length - 1 ? SCREEN_FRAMES : KEY_FRAMES)
    if (i === 0 && taps.length > 1 && opened) await opened()
  }
  return hits
}

/** A reader over a copy of main RAM. */
async function ramOf(page: Page): Promise<{ ram: Uint8Array; read: ReadRam }> {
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
  page: Page,
  numbers: Bw2Numbers,
  orders: Orders,
  at: { server?: number },
): Promise<{ line: string; ok: boolean }> {
  const { ram, read } = await ramOf(page)
  if (at.server === undefined) {
    const proc = numbers.symbols.BattleServer_ProcSelectAction?.address ?? 0
    const servers = findServers(ram, MAIN_RAM_START, proc, numbers.battle)
    const [server] = servers
    if (servers.length !== 1 || server === undefined) {
      return { line: `${String(servers.length)} servers`, ok: false }
    }
    at.server = server
  }
  const { single } = numbers.battle
  const mons = (side: 'near' | 'far') =>
    partyMons(read, at.server ?? 0, numbers.battle, clientOf(single, side))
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

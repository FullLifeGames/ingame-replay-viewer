// The pictures of the run in Showdown's battle room (#247), into the folder `--frames` names, out of
// the tracked tree (ADR 0002): Red's whole window at each named moment, and both windows side by side
// as the start page places them on one screen. None is taken while the page asks for the game file.
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import type { SetSize } from '../e2e/live-room-windows.ts'
import { log } from './gen5-page.ts'
import { DESKTOP } from './live-room-browser.ts'

const SHOT_MS = 30_000
const HALF = { width: DESKTOP.width / 2, height: DESKTOP.height }
/** How long a window takes to lay itself out at a new size. */
const LAYOUT_MS = 2_500

/** A page with both pictures beside each other. */
export const pairPage = (pictures: readonly Buffer[]): string => {
  const images = pictures.map((each) => {
    const source = `data:image/png;base64,${each.toString('base64')}`
    return `<img src="${source}" width="${String(HALF.width)}" height="${String(HALF.height)}">`
  })
  return `<!doctype html><style>body{margin:0;display:flex}img{display:block}</style>${images.join('')}`
}

export interface RoomShots {
  /** Red's window, unless the page asks for the game file. */
  red(name: string): Promise<void>
  /** Both windows at half the screen's width, then back to its whole. */
  both(name: string): Promise<void>
}

interface ShotWindows {
  readonly red: Page
  readonly blue: Page
  readonly setSize: SetSize
  readonly folder: string
}

export function roomShots({ red, blue, setSize, folder }: ShotWindows): RoomShots {
  mkdirSync(folder, { recursive: true })
  let count = 0
  const pathOf = (name: string) => {
    count += 1
    return join(folder, `${String(count).padStart(2, '0')}-${name}.png`)
  }
  const asking = () => red.frameLocator('#irv-room iframe').locator('#room-pick').isVisible()
  const pair = async (name: string) => {
    for (const page of [red, blue]) await setSize(page, HALF)
    await red.waitForTimeout(LAYOUT_MS)
    const pictures: Buffer[] = []
    for (const page of [red, blue]) pictures.push(await page.screenshot({ timeout: SHOT_MS }))
    const sheet = await red.context().newPage()
    try {
      await setSize(sheet, DESKTOP)
      await sheet.setContent(pairPage(pictures))
      await sheet.screenshot({ path: pathOf(name), timeout: SHOT_MS })
    } finally {
      await sheet.close()
    }
  }
  /** A picture that fails costs the run nothing but the picture. */
  const guarded = async (name: string, take: () => Promise<void>) => {
    if (await asking()) {
      log(`no picture ${name}: the page asks for the game file`)
      return
    }
    await take().catch((error: unknown) => {
      log(`no picture ${name}: ${String(error).split('\n')[0] ?? ''}`)
    })
  }
  return {
    red: (name) =>
      guarded(name, async () => {
        await red.screenshot({ path: pathOf(name), timeout: SHOT_MS })
      }),
    both: async (name) => {
      await guarded(name, () => pair(name))
      for (const page of [red, blue]) await setSize(page, DESKTOP)
      await red.bringToFront()
    },
  }
}

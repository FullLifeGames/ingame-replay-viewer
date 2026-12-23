// The measurement behind PICTURE_SETTLE (#223): pictures of the core, one after the other, while a
// jump to turn 1 runs its wait after the load, each named by the emulated frames that bound it; and
// what the page's jump changes in EmulatorJS, read in the running page: the sound's sources and
// gains, the volume, and whether a paused game plays again. It logs, and checks nothing.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import type { Gen5Global } from '../src/gen5/hook.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { log } from './gen5-page.ts'

/** Pictures at most, so that a run that never loads ends. */
const PICTURES = 120

interface Picture {
  from: number
  to: number
  status: string
  png: string
}

/** Pictures until the run is `frames` emulated frames past the kept state's `frame`. */
export async function settlePictures(
  page: Page,
  label: string,
  { frame, frames }: { frame: number; frames: number },
): Promise<void> {
  const pictures = await page.evaluate(
    async ({ last, most }) => {
      const { gen5 } = globalThis as unknown as Gen5Global
      const taken: Picture[] = []
      for (let i = 0; i < most; i += 1) {
        const { frame: from } = gen5.runReport()
        const png = await gen5.screenshot()
        const { frame: to, status } = gen5.runReport()
        taken.push({ from, to, status, png })
        // `from` still counts the run before until the load is in, so the end goes by `to`.
        if (status === 'failed' || status === 'done' || (status === 'running' && to >= last)) break
      }
      return taken
    },
    { last: frame + frames, most: PICTURES },
  )
  mkdirSync(GEN5_PATHS.frames, { recursive: true })
  pictures.forEach(({ from, to, status, png }, i) => {
    const name = `${label}-settle-${String(i).padStart(3, '0')}.png`
    writeFileSync(join(GEN5_PATHS.frames, name), Buffer.from(png, 'base64'))
    log(
      `picture ${name}: ${status}, ${String(from - frame)} to ${String(to - frame)} frames after the load`,
    )
  })
}

/** Reads the sound and the pause of EmulatorJS in the running page. */
export async function logSoundAndPause(page: Page): Promise<void> {
  const found = await page.evaluate(async () => {
    interface Source {
      gain?: { gain?: { value: number } }
    }
    interface Emulator {
      volume?: number
      muted?: boolean
      paused?: boolean
      play?: () => void
      pause: () => void
      gameManager: {
        getFrameNum: () => number
        Module: { AL?: { currentCtx?: { sources?: Record<string, Source> } } }
      }
    }
    const emulator = (globalThis as unknown as { EJS_emulator: Emulator }).EJS_emulator
    const manager = emulator.gameManager
    const sources = Object.values(manager.Module.AL?.currentCtx?.sources ?? {})
    const run = async () => {
      const from = manager.getFrameNum()
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return manager.getFrameNum() - from
    }
    const sound = {
      al: manager.Module.AL !== undefined,
      sources: sources.length,
      gains: sources.map((source) => source.gain?.gain?.value),
      volume: emulator.volume,
      muted: emulator.muted,
      play: typeof emulator.play,
    }
    emulator.pause()
    const paused = { flag: emulator.paused, framesInOneSecond: await run() }
    emulator.play?.()
    return { sound, paused, played: { flag: emulator.paused, framesInOneSecond: await run() } }
  })
  log(`sound and pause: ${JSON.stringify(found)}`)
}

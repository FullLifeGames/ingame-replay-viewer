// Our own build of the Gen 5 page's core as the servers and the licences page find it (#266).
// scripts/gen5-core-build.ts puts a stamp into the core's archive: which build it is, the flags it
// adds to EmulatorJS's, and the viewer's commit and the day it was built. EmulatorJS passes over
// that file. So the licences page reads what it says of the core from the bytes the page sends, and
// the built page keeps the core that its licences page describes in its own folder.
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { unpack7z } from '../src/gen5/seven-zip.ts'
import { OWN_CORE_PATH } from '../src/gen5/unpacker.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** The stamp's name in the archive. */
export const STAMP_FILE = 'viewer.json'

export interface CoreStamp {
  /** Its name in scripts/gen5-core-flags.ts. */
  build: string
  /** What the script adds to EmulatorJS's own command lines. */
  flags: readonly string[]
  /** The viewer's commit the script ran at, the UTC day, and whether the tree had changes. */
  commit: string
  date: string
  dirty: boolean
}

const isStamp = (value: unknown): value is CoreStamp => {
  const { build, flags, commit, date, dirty } = (value ?? {}) as Partial<
    Record<keyof CoreStamp, unknown>
  >
  const words = [build, commit, date].every((word) => typeof word === 'string')
  return words && Array.isArray(flags) && typeof dirty === 'boolean'
}

/** The stamp among an unpacked core's files; throws, naming the script, when there is none. */
export function stampIn(files: readonly { name: string; bytes: Uint8Array }[]): CoreStamp {
  const file = files.find(({ name }) => name === STAMP_FILE)
  let stamp: unknown
  try {
    stamp = JSON.parse(new TextDecoder().decode(file?.bytes))
  } catch {
    stamp = undefined
  }
  if (isStamp(stamp)) return stamp
  throw new Error('our own core does not say how it was built: run node scripts/gen5-core-build.ts')
}

/** The stamp of our own core, or undefined where nobody built it. */
export function readOwnCore(core: string = GEN5_PATHS.ownCore): CoreStamp | undefined {
  return existsSync(core) ? stampIn(unpack7z(new Uint8Array(readFileSync(core)))) : undefined
}

/** Puts our own core, where there is one, into the built page's folder `built`. */
export function placeOwnCore(built: string, core: string = GEN5_PATHS.ownCore): void {
  if (!existsSync(core)) return
  const placed = join(built, OWN_CORE_PATH)
  mkdirSync(dirname(placed), { recursive: true })
  copyFileSync(core, placed)
}

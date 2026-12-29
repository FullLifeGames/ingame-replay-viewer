// Builds the direct entry's routine (#97, rom/gen5/routine.c) and the scenery's (#273,
// rom/gen5/scenery.c) with the ARM compiler into build/gen5/routine.json, whose code the page writes
// into the game's memory (ADR 0007). Nothing it
// writes is committed (ADR 0002). CI has no ARM compiler and builds nothing (D7).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { ORDER_MEMBERS, type RoutineBuild } from '../src/gen5/routine-order.ts'
import { SCENERY_MEMBERS, type SceneryBuild } from '../src/gen5/scenery-order.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import {
  checkOrderMembers,
  cStructMembers,
  functionOffset,
  procOffsets,
  refuseDiffering,
  refuseRelocations,
  refuseUndefined,
  SCENERY_FUNCTION,
} from './gen5-routine-text.ts'

/** The ARM compiler, which the build machine has and CI has not (D7). */
export const GCC = 'arm-none-eabi-gcc'

/** The compiler's flags; the README and the ledger give the reason for each. */
export const ROUTINE_FLAGS = [
  // The DS's main CPU (ARMv5TE), in Thumb as the game's own procs
  '-mcpu=arm946e-s',
  '-mthumb',
  '-Os',
  '-std=c11',
  // No library, no header, no builtin: every call goes through the order block
  '-ffreestanding',
  '-nostdinc',
  // Code that runs wherever the page puts it
  '-fPIC',
  // No unwind tables, whose entries name the compiler's library
  '-fno-asynchronous-unwind-tables',
  '-fno-unwind-tables',
  '-fno-ident',
  '-Wall',
  '-Wextra',
  '-Werror',
]

const tool = (name: string, args: string[]) => execFileSync(name, args, { encoding: 'utf8' })

interface Run {
  bytes: Uint8Array
  nm: string
}

/** One compile into a fresh folder: the object's checks, then its one code section's bytes. */
export function compileOnce(source: string): Run {
  const dir = mkdtempSync(join(tmpdir(), 'gen5-routine-'))
  try {
    const object = join(dir, 'routine.o')
    const binary = join(dir, 'routine.bin')
    tool(GCC, [...ROUTINE_FLAGS, '-c', source, '-o', object])
    refuseUndefined(tool('arm-none-eabi-nm', ['-u', object]))
    refuseRelocations(tool('arm-none-eabi-readelf', ['-r', object]))
    tool('arm-none-eabi-objcopy', ['-O', 'binary', '-j', '.text', object, binary])
    return { bytes: new Uint8Array(readFileSync(binary)), nm: tool('arm-none-eabi-nm', [object]) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** `source` compiled twice into the same bytes, once its struct `name` holds `members`. */
function compileTwice(source: string, name: string, members: readonly string[]): Run {
  checkOrderMembers(cStructMembers(readFileSync(source, 'utf8'), name), members)
  const first = compileOnce(source)
  refuseDiffering(first.bytes, compileOnce(source).bytes)
  return first
}

/** What each build holds of its code and its order block. */
const codeOf = ({ bytes }: Run, members: readonly string[]) => ({
  bytes: [...bytes],
  size: bytes.length,
  order: [...members],
  sha256: createHash('sha256').update(bytes).digest('hex'),
})

/** Builds the scenery's routine (#273). */
export function buildScenery(source = GEN5_PATHS.scenerySource): SceneryBuild {
  const run = compileTwice(source, 'SceneryBlock', SCENERY_MEMBERS)
  return { ...codeOf(run, SCENERY_MEMBERS), run: functionOffset(run.nm, SCENERY_FUNCTION) }
}

/** Builds each routine twice and returns the build once both runs agree and every check passes. */
export function buildRoutine(source = GEN5_PATHS.routineSource): RoutineBuild {
  const run = compileTwice(source, 'OrderBlock', ORDER_MEMBERS)
  const functions = procOffsets(run.nm)
  for (const [role, offset] of Object.entries(functions)) {
    if (offset >= run.bytes.length) throw new Error(`the proc's ${role} lies outside the code`)
  }
  return {
    ...codeOf(run, ORDER_MEMBERS),
    functions,
    compiler: tool(GCC, ['--version']).split('\n')[0] ?? '',
    flags: [...ROUTINE_FLAGS],
    scenery: buildScenery(),
  }
}

function main(): void {
  const build = buildRoutine()
  mkdirSync(dirname(GEN5_PATHS.routineJson), { recursive: true })
  writeFileSync(GEN5_PATHS.routineJson, `${JSON.stringify(build, null, 2)}\n`)
  const line = (name: string, { size, sha256, order }: RoutineBuild | SceneryBuild) =>
    `${name}: ${String(size)} bytes, sha256 ${sha256}, order block of ${String(order.length)} words`
  const lines = [
    line('routine.c', build),
    line('scenery.c', build.scenery),
    'wrote build/gen5/routine.json',
  ]
  process.stdout.write(lines.map((line) => `gen5-routine: ${line}\n`).join(''))
}

if (import.meta.main) main()

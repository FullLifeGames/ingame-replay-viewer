// node scripts/wasm-live.ts near|far|<seed> --out <dir> (#194): plays a whole Gen 9 OU battle live
// in the WebAssembly build (build/wasm/irv-emerald.js) in Node, by keys alone. The practice
// battle's two sample teams meet in @pkmn/sim, and the page's own player writes the parts and takes
// the picks (scripts/wasm-live-battle.ts), so the run tests the shipped code from the server's
// messages to the pick; the add-on, the browser and the worker are missing. `near` and `far` are
// the pinned battles that the near and the far side win (scripts/wasm-live-seeds.ts).
// A dry run without the module comes first: it counts the menus, which bound the frames, and the
// module's run must give the same choices. At each menu the run compares both parties of the game
// with Showdown's requests, and at the END the game's outcome with the simulator's winner. It
// prints what it compared and what it left out. The menus' frames go to <dir> as PNG, outside the
// tracked tree. The module plays in a child of its own (`--play`) under the watch of
// wasm-run-child.ts.
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { runnerImport } from 'vite'

import { readMon, readOutcome, readReadIds } from '../src/web/wasm/reads.ts'
import { runCliAsync } from './rom-cli.ts'
import { ROM_DIR } from './rom-config.ts'
import { REPO_DIR } from './rom-paths.ts'
import { wasmPaths } from './wasm-compile.ts'
import type * as Dry from './wasm-live-dry.ts'
import type { LiveResult } from './wasm-live-run.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'
import { playChild } from './wasm-run-child.ts'
import { type ModuleFactory, playHook, readLiveLayouts, writeFrames } from './wasm-run-hook.ts'
import { runPlace } from './wasm-run.ts'

const USAGE = 'usage: node scripts/wasm-live.ts near|far|<seed> --out <dir>'
const READS_HEADER = join(ROM_DIR, 'wasm', 'include', 'irv_wasm_read.h')

const say = (line: string) => process.stderr.write(`wasm-live: ${line}\n`)

interface Args {
  readonly name: string
  readonly seed: number
  readonly out: string
  /** The child's side: plays the module here. */
  readonly play: boolean
}

const seedOf = (name: string): number =>
  name === 'near' || name === 'far' ? LIVE_SEEDS[name] : Number(name)

function parseArgs(argv: readonly string[]): Args {
  const [name = '', flag, out, play, ...rest] = argv
  const seed = /^(?:near|far|\d+)$/.test(name) ? seedOf(name) : undefined
  const known = (play === undefined || play === '--play') && rest.length === 0
  if (seed === undefined || flag !== '--out' || out === undefined || !known) throw new Error(USAGE)
  return { name, seed, out: resolve(out), play: play !== undefined }
}

/** What the run played, what it compared, and what it could not. */
function report({ scenes, parties, ...result }: LiveResult): string[] {
  const { menus, turns, winner, outcome, finishedAt } = result
  const missing = Object.entries(scenes).flatMap(([scene, count]) => (count === 0 ? [scene] : []))
  return [
    `${String(turns)} turns, ${String(menus)} menus, ${JSON.stringify(scenes)}`,
    ...(missing.length === 0 ? [] : [`NOT IN THIS BATTLE: ${missing.join(', ')}`]),
    `the parties equal Showdown’s requests at all ${String(parties.menus)} menus: ` +
      `${String(parties.compared)} Pokémon by species, HP, maximum HP and status`,
    `NOT COMPARED: the status and the maximum HP of ${String(parties.faintedStatuses)} fainted Pokémon, ` +
      'and the parties after the last menu, which has no request',
    `the game’s outcome is ${outcome}, the simulator’s winner ${winner}; END at frame ${String(finishedAt)}`,
  ]
}

async function playHere({ name, seed, out }: Args): Promise<void> {
  const path = join(REPO_DIR, 'scripts', 'wasm-live-dry.ts')
  const runner = await runnerImport<typeof Dry>(path, { configFile: false, logLevel: 'silent' })
  const { dry, run } = runner.module.planLive(seed)
  say(`${name}: the dry run of seed ${String(seed)} gives ${String(dry.result.menus)} menus`)
  const { module } = runPlace(wasmPaths(REPO_DIR).out)
  const factory = ((await import(pathToFileURL(module).href)) as { default: ModuleFactory }).default
  const ids = readReadIds(readFileSync(READS_HEADER, 'utf8'))
  const start = performance.now()
  const frames = await playHook(
    factory,
    {
      stream: run.stream,
      step: (view, game) =>
        run.step(view, {
          mon: (side, slot) => readMon(game, ids, side, slot),
          outcome: () => readOutcome(game, ids),
        }),
    },
    readLiveLayouts(),
  )
  writeFrames(out, frames)
  for (const line of report(run.result)) say(`${name}: ${line}`)
  const [played, planned] = [run.result.choices, dry.result.choices].map((all) => all.join(', '))
  say(`${name}: the near side chose ${played ?? ''}`)
  if (played !== planned) throw new Error(`${name}: the dry run chose otherwise: ${planned ?? ''}`)
  const seconds = ((performance.now() - start) / 1000).toFixed(0)
  say(`${name}: passed in ${seconds} s, ${String(frames.size)} frames in the out folder`)
}

async function main(): Promise<void> {
  await runCliAsync('wasm-live', async () => {
    const args = parseArgs(process.argv.slice(2))
    const { name, out, play } = args
    if (play) await playHere(args)
    else await playChild(name, fileURLToPath(import.meta.url), [name, '--out', out, '--play'])
  })
}

if (import.meta.main) await main()

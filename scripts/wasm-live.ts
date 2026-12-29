// node scripts/wasm-live.ts near|far|revive|doubles-near|doubles-far|vgc|doubles-last|natdex-near|
// natdex-far|natdex-doubles-near|natdex-doubles-far|dynamax|random-near|random-far|
// random-doubles-near|random-doubles-far|random-fox|random-foe-fox|random-forme|random8-near|random8-far|
// random8-types|random8-fox|late|late8|held|held-doubles|late-held|<seed> --out <dir>
// [--suspend] (#194): plays a whole battle live in the WebAssembly build
// (build/wasm/irv-emerald.js) in Node, by keys alone. The practice battle's two sample teams meet
// in @pkmn/sim, and the page's own player writes the parts and takes the picks
// (scripts/wasm-live-battle.ts), so the run tests the shipped code from the server's messages to
// the pick; the add-on, the browser and the worker are missing. `near` and `far` are
// the pinned battles that the near and the far side win, and `revive` is the pinned battle in which
// the near side's Pawmot uses Revival Blessing (#231, scripts/wasm-live-seeds.ts). `doubles-near`
// and `doubles-far` are whole Doubles OU battles, and `vgc` a VGC 2025 Reg I battle that brings
// four of six (#251, wasm-live-double-setups.ts). `doubles-last` is a Doubles OU battle in which two
// places are forced with one Pokémon left, and B in the left list sends it to the right one (#261).
// The `natdex` runs are National Dex battles with Mega Evolution, Z-Moves and Ultra Burst, and
// `dynamax` is a Gen 8 battle with a Gigantamax (#252, wasm-live-gimmick-setups.ts). The `random`
// runs are Gen 9 Random Battles without Team Preview (#258), and the `random8` runs Gen 8's with
// Dynamax (#259, both wasm-live-random.ts). In `late` and `late8` the player's Showdown tab reloads
// at a turn, and the game goes there out of sight first (#260). In the `held` runs the foe picks
// after its Pokémon fainted or left only once the game played everything it holds, and the run
// compares and keeps a frame there (#265, wasm-live-held.ts).
// A dry run without the module comes first: it counts the menus, which bound the frames, and the
// module's run must give the same choices. At each menu the run compares both parties of the game
// with Showdown's requests, and at the END the game's outcome with the simulator's winner. It
// prints what it compared and what it left out, and fails on a scene the battle did not hold,
// whatever the seed, and on a last frame of one colour, 600 frames after END (#271,
// wasm-live-report.ts). The menus' frames go to <dir> as PNG, outside the
// tracked tree. `--suspend` plays the module as a page without shared memory does (#248,
// wasm-live-suspended.ts). The module plays in a child of its own (`--play`) under the watch of
// wasm-run-child.ts.
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { runnerImport } from 'vite'

import { readMon, readOutcome, readSlotAt } from '../src/web/wasm/reads.ts'
import type { SlotDescription } from '../src/patch/slot.ts'
import { runCliAsync } from './rom-cli.ts'
import { OUTPUT_NAMES } from './rom-outputs.ts'
import { buildPaths, REPO_DIR } from './rom-paths.ts'
import { wasmPaths } from './wasm-compile.ts'
import type * as Dry from './wasm-live-dry.ts'
import { checkLastFrame, checkScenes, report } from './wasm-live-report.ts'
import { LIVE_SEEDS } from './wasm-live-seeds.ts'
import { playChild } from './wasm-run-child.ts'
import { LINK_OUTPUTS } from './wasm-link.ts'
import { playSuspended } from './wasm-live-suspended.ts'
import {
  type LiveHook,
  type LiveLayouts,
  type ModuleFactory,
  playHook,
  readLiveLayouts,
  writeFrames,
} from './wasm-run-hook.ts'
import { runPlace } from './wasm-run.ts'

const RUNS = Object.keys(LIVE_SEEDS).join('|')
const USAGE = `usage: node scripts/wasm-live.ts ${RUNS}|<seed> --out <dir> [--suspend]`

const say = (line: string) => process.stderr.write(`wasm-live: ${line}\n`)

interface Args {
  readonly name: string
  readonly seed: number
  readonly out: string
  /** Without shared memory, on one thread that suspends the module at each frame. */
  readonly suspend: boolean
  /** The child's side: plays the module here. */
  readonly play: boolean
}

const isPinned = (name: string): name is keyof typeof LIVE_SEEDS => Object.hasOwn(LIVE_SEEDS, name)

const seedOf = (name: string): number => (isPinned(name) ? LIVE_SEEDS[name] : Number(name))

function parseArgs(argv: readonly string[]): Args {
  const [name = '', flag, out, ...options] = argv
  const seed = isPinned(name) || /^\d+$/.test(name) ? seedOf(name) : undefined
  const known = options.every((option) => option === '--suspend' || option === '--play')
  if (seed === undefined || flag !== '--out' || out === undefined || !known) throw new Error(USAGE)
  const [suspend, play] = [options.includes('--suspend'), options.includes('--play')]
  return { name, seed, out: resolve(out), suspend, play }
}

/** Plays `hook` in the built module, on the way the run asks for. */
async function playModule(hook: LiveHook, layouts: LiveLayouts, suspend: boolean) {
  const { module } = runPlace(wasmPaths(REPO_DIR).out)
  const glueUrl = pathToFileURL(module).href
  if (!suspend) {
    const factory = ((await import(glueUrl)) as { default: ModuleFactory }).default
    return playHook(factory, hook, layouts)
  }
  const wasm = readFileSync(join(dirname(module), LINK_OUTPUTS.wasm))
  const slot = readFileSync(join(buildPaths().outDir, OUTPUT_NAMES.slot), 'utf8')
  const place = {
    module: new WebAssembly.Module(wasm),
    glueUrl,
    slot: JSON.parse(slot) as SlotDescription,
  }
  return playSuspended(place, hook, layouts)
}

async function playHere({ name, seed, out, suspend }: Args): Promise<void> {
  const path = join(REPO_DIR, 'scripts', 'wasm-live-dry.ts')
  const runner = await runnerImport<typeof Dry>(path, { configFile: false, logLevel: 'silent' })
  const { dry, run } = runner.module.planLive(seed, name)
  say(`${name}: the dry run of seed ${String(seed)} gives ${String(dry.result.menus)} menus`)
  const layouts = readLiveLayouts()
  const start = performance.now()
  const frames = await playModule(
    {
      stream: run.stream,
      step: (view, game) =>
        run.step(view, {
          mon: (side, slot) => readMon(game, layouts.reads, side, slot),
          onField: (position) => readSlotAt(game, layouts.reads, position),
          outcome: () => readOutcome(game, layouts.reads),
        }),
    },
    layouts,
    suspend,
  )
  writeFrames(out, frames)
  for (const line of report(run.result)) say(`${name}: ${line}`)
  const [played, planned] = [run.result.choices, dry.result.choices].map((all) => all.join(', '))
  say(`${name}: the near side chose ${played ?? ''}`)
  if (played !== planned) throw new Error(`${name}: the dry run chose otherwise: ${planned ?? ''}`)
  const seconds = ((performance.now() - start) / 1000).toFixed(0)
  checkScenes(name, run.result.scenes)
  checkLastFrame(name, frames)
  say(`${name}: passed in ${seconds} s, ${String(frames.size)} frames in the out folder`)
}

async function main(): Promise<void> {
  await runCliAsync('wasm-live', async () => {
    const args = parseArgs(process.argv.slice(2))
    const { name, out, play, suspend } = args
    if (play) await playHere(args)
    else
      await playChild(name, fileURLToPath(import.meta.url), [
        name,
        '--out',
        out,
        ...(suspend ? ['--suspend'] : []),
        '--play',
      ])
  })
}

if (import.meta.main) await main()

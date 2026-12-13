// node scripts/wasm-run-choose.ts <run> --out <dir> (#192, D17): plays a live stream in the
// WebAssembly build (build/wasm/irv-emerald.js) in Node, with keys, parts and the close word
// through the live channel (src/web/wasm/live-channel.ts) in one process. <run> is `menus`, the
// hand-made battle that opens each menu once, or a test replay's id played as a live battle
// (scripts/wasm-run-choose-plans.ts). The driver (scripts/wasm-run-choose-driver.ts) presses each
// menu's keys, checks the live block's pick and appends the next part; the run fails by name on
// another pick, a menu that never ends, a refused part or no END within the frame limit. The
// frames of each menu and of the near box at the first menu go to <dir> as PNG, which stays out
// of the tracked tree; the near box's HP numbers must show in a live battle. The module plays in a
// child of its own (`--play`), which the parent ends on a hang (wasm-run-child.ts, #194).
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { runnerImport } from 'vite'

import { runCliAsync } from './rom-cli.ts'
import { REPO_DIR } from './rom-paths.ts'
import { type Frame, SCREEN, isBlank } from './rom-shot-probes.ts'
import { wasmPaths } from './wasm-compile.ts'
import { playChild } from './wasm-run-child.ts'
import {
  ChooseDriver,
  type ChooseLimits,
  chooseLimits,
  type ChoosePlan,
  HP_SHOT,
} from './wasm-run-choose-driver.ts'
import type * as Plans from './wasm-run-choose-plans.ts'
import {
  type LiveLayouts,
  type ModuleFactory,
  playHook,
  readLiveLayouts,
  writeFrames,
} from './wasm-run-hook.ts'
import { runPlace } from './wasm-run.ts'

export interface ChooseResult {
  readonly picks: ChooseDriver['picks']
  readonly finishedAt: number | undefined
  /** The frames the key script names, the near box at the first menu and the last frame. */
  readonly frames: ReadonlyMap<string, Frame>
}

const say = (line: string) => process.stderr.write(`wasm-run-choose: ${line}\n`)

/** Plays `plan` in a fresh module until its END, or throws the run's fault. */
export async function playChoose(
  factory: ModuleFactory,
  plan: ChoosePlan,
  layouts: LiveLayouts,
  limits: ChooseLimits = chooseLimits(plan.menus.length),
): Promise<ChooseResult> {
  const driver = new ChooseDriver(plan, limits)
  const hook = { stream: plan.stream, step: driver.step.bind(driver) }
  const frames = await playHook(factory, hook, layouts)
  return { picks: driver.picks, finishedAt: driver.finishedAt, frames }
}

/** The near box's HP numbers show in a live battle: their strip holds more than its background. */
function hpNumbersShown(frame: Frame | undefined): boolean {
  return frame !== undefined && !isBlank(frame, SCREEN.nearHpDigits)
}

const USAGE = 'usage: node scripts/wasm-run-choose.ts menus|<test replay id> --out <dir>'

interface Args {
  readonly name: string
  readonly out: string
  /** The child's side: plays the module here. */
  readonly play: boolean
}

function parseArgs(argv: readonly string[]): Args {
  const [name, flag, out, play, ...rest] = argv
  const known = play === undefined || play === '--play'
  if (name === undefined || flag !== '--out' || out === undefined || !known || rest.length > 0) {
    throw new Error(USAGE)
  }
  return { name, out: resolve(out), play: play !== undefined }
}

async function playHere(name: string, out: string): Promise<void> {
  const path = join(REPO_DIR, 'scripts', 'wasm-run-choose-plans.ts')
  const plans = await runnerImport<typeof Plans>(path, { configFile: false, logLevel: 'silent' })
  const plan = plans.module.choosePlan(name)
  say(`${name}: ${String(plan.stream.length)} bytes at the start, ${JSON.stringify(plan.count)}`)
  const { module } = runPlace(wasmPaths(REPO_DIR).out)
  const factory = ((await import(pathToFileURL(module).href)) as { default: ModuleFactory }).default
  const start = performance.now()
  const result = await playChoose(factory, plan, readLiveLayouts())
  writeFrames(out, result.frames)
  const seconds = ((performance.now() - start) / 1000).toFixed(0)
  const limit = String(chooseLimits(plan.menus.length).frames)
  say(
    `${name}: ${String(result.picks.length)} menus picked as the key script, END at frame ${String(result.finishedAt)} of at most ${limit}, ${seconds} s`,
  )
  if (!hpNumbersShown(result.frames.get(HP_SHOT)))
    throw new Error(`${name}: the near box shows no HP numbers at the first menu`)
  say(
    `${name}: the near box shows its HP numbers; ${String(result.frames.size)} frames in the out folder`,
  )
}

async function main(): Promise<void> {
  await runCliAsync('wasm-run-choose', async () => {
    const { name, out, play } = parseArgs(process.argv.slice(2))
    if (play) await playHere(name, out)
    else await playChild(name, fileURLToPath(import.meta.url), [name, '--out', out, '--play'])
  })
}

if (import.meta.main) await main()

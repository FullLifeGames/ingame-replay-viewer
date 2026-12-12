// node scripts/wasm-run-choose.ts <run> --out <dir> (#192, D17): plays a live stream in the
// WebAssembly build (build/wasm/irv-emerald.js) in Node, with keys, parts and the close word
// through the live channel (src/web/wasm/live-channel.ts) in one process. <run> is `menus`, the
// hand-made battle that opens each menu once, or a test replay's id played as a live battle
// (scripts/wasm-run-choose-plans.ts). The driver (scripts/wasm-run-choose-driver.ts) presses each
// menu's keys, checks the live block's pick and appends the next part; the run fails by name on
// another pick, a menu that never ends, a refused part or no END within the frame limit. The
// frames of each menu and of the near box at the first menu go to <dir> as PNG, which stays out
// of the tracked tree; the near box's HP numbers must show in a live battle. A hang inside the
// module cannot be interrupted from Node, so the run belongs under `timeout`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { deflateSync, crc32 } from 'node:zlib'

import { runnerImport } from 'vite'

import { writeKeyInput } from '../src/web/wasm/keys.ts'
import { readLiveLayout, type LiveLayout } from '../src/web/wasm/live.ts'
import {
  appendPart,
  askClose,
  createLiveShared,
  type LiveSide,
  liveRoom,
  liveSide,
  readLiveMirror,
} from '../src/web/wasm/live-channel.ts'
import { readProgress, readProgressLayout, type ProgressLayout } from '../src/web/wasm/progress.ts'
import { runCliAsync } from './rom-cli.ts'
import { REPO_DIR } from './rom-paths.ts'
import { type Frame, SCREEN, isBlank } from './rom-shot-probes.ts'
import { PROGRESS_HEADER_PATH } from './rom-shot-run.ts'
import { ROM_DIR } from './rom-config.ts'
import { wasmPaths } from './wasm-compile.ts'
import {
  CHOOSE_LIMITS,
  ChooseDriver,
  type ChooseLimits,
  type ChoosePlan,
  type Act,
  type FrameView,
  HP_SHOT,
} from './wasm-run-choose-driver.ts'
import type * as Plans from './wasm-run-choose-plans.ts'
import { type GameModule, type ModuleHooks, readFrame, runPlace, writeStream } from './wasm-run.ts'
import { ModuleTrap } from './wasm-run-report.ts'

export { ChooseError, type ChooseMenu, type ChoosePlan } from './wasm-run-choose-driver.ts'

type ModuleFactory = (hooks: ModuleHooks) => Promise<GameModule>

export interface ChooseLayouts {
  readonly progress: ProgressLayout
  readonly live: LiveLayout
}

export function readChooseLayouts(): ChooseLayouts {
  return {
    progress: readProgressLayout(readFileSync(PROGRESS_HEADER_PATH, 'utf8')),
    live: readLiveLayout(readFileSync(join(ROM_DIR, 'include', 'replay_live.h'), 'utf8')),
  }
}

export interface ChooseResult {
  readonly picks: ChooseDriver['picks']
  readonly finishedAt: number | undefined
  /** The frames the key script names, the near box at the first menu and the last frame. */
  readonly frames: ReadonlyMap<string, Frame>
}

// Thrown from the frame import to end AgbMain; an object, never a number (wasm-run.ts).
class Stop extends Error {
  override name = 'Stop'
}

const say = (line: string) => process.stderr.write(`wasm-run-choose: ${line}\n`)

interface Running {
  live?: { channel: SharedArrayBuffer; side: LiveSide }
  failure?: Error
  frame: number
  readonly layouts: ChooseLayouts
}

/** One frame of the page's side: the driver's act for the next frame, through the channel. */
function pageFrame(game: GameModule, pixels: number, step: (act: FrameView) => Act, run: Running) {
  const { live } = run
  if (live === undefined) throw new Stop()
  live.side.beforeTick(game)
  const progress = readProgress(game.HEAPU8, game._IrvWasm_Progress(), run.layouts.progress)
  const act = step({ frame: run.frame, mirror: readLiveMirror(live.channel), progress })
  if (act.close !== undefined) askClose(live.channel, act.close)
  if (act.append !== undefined) appendPart(live.channel, act.append)
  writeKeyInput(game.HEAPU16, act.held)
  live.side.afterTick(game)
  return {
    shots: act.shots.map((name) => [name, readFrame(game.HEAPU16, pixels)] as const),
    done: act.done,
  }
}

/** Plays `plan` in a fresh module until its END, or throws the run's fault. */
export async function playChoose(
  factory: ModuleFactory,
  plan: ChoosePlan,
  layouts: ChooseLayouts,
  limits: ChooseLimits = CHOOSE_LIMITS,
): Promise<ChooseResult> {
  const driver = new ChooseDriver(plan, limits)
  const frames = new Map<string, Frame>()
  const run: Running = { frame: 0, layouts }
  const game: GameModule = await factory({
    irvAudio: () => undefined,
    irvFrame: (pixels) => {
      run.frame++
      try {
        const { shots, done } = pageFrame(game, pixels, (view) => driver.step(view), run)
        for (const [name, frame] of shots) frames.set(name, frame)
        if (run.frame % 1000 === 0)
          say(`frame ${String(run.frame)}, ${String(driver.picks.length)} picks`)
        if (done) throw new Stop()
      } catch (error) {
        if (!(error instanceof Stop))
          run.failure =
            error instanceof Error ? error : new Error('the frame hook failed', { cause: error })
        throw new Stop()
      }
    },
    print: (line) => say(`game: ${line}`),
    printErr: (line) => say(`game: ${line}`),
  })
  const slot = writeStream(game, plan.stream)
  const channel = createLiveShared(liveRoom(slot, plan.stream))
  run.live = { channel, side: liveSide(channel, layouts.live, slot) }
  writeKeyInput(game.HEAPU16, 0)
  try {
    game._AgbMain()
  } catch (error) {
    if (!(error instanceof Stop)) throw new ModuleTrap(run.frame, error)
    if (run.failure !== undefined) throw run.failure
    return { picks: driver.picks, finishedAt: driver.finishedAt, frames }
  }
  throw new Error(`AgbMain returned after ${String(run.frame)} frames`)
}

function png({ width, height, rgb }: Frame): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length, 0)
    head.write(type, 4, 'ascii')
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0)
    return Buffer.concat([head, data, sum])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2], 8)
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++)
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1)
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** The near box's HP numbers show in a live battle: their strip holds more than its background. */
function hpNumbersShown(frame: Frame | undefined): boolean {
  return frame !== undefined && !isBlank(frame, SCREEN.nearHpDigits)
}

const USAGE = 'usage: node scripts/wasm-run-choose.ts menus|<test replay id> --out <dir>'

function parseArgs(argv: readonly string[]): { name: string; out: string } {
  const [name, flag, out] = argv
  if (name === undefined || flag !== '--out' || out === undefined || argv.length !== 3) {
    throw new Error(USAGE)
  }
  return { name, out: resolve(out) }
}

async function main(): Promise<void> {
  await runCliAsync('wasm-run-choose', async () => {
    const { name, out } = parseArgs(process.argv.slice(2))
    const path = join(REPO_DIR, 'scripts', 'wasm-run-choose-plans.ts')
    const plans = await runnerImport<typeof Plans>(path, { configFile: false, logLevel: 'silent' })
    const plan = plans.module.choosePlan(name)
    say(`${name}: ${String(plan.stream.length)} bytes at the start, ${JSON.stringify(plan.count)}`)
    const { module } = runPlace(wasmPaths(REPO_DIR).out)
    const factory = ((await import(pathToFileURL(module).href)) as { default: ModuleFactory })
      .default
    const start = performance.now()
    const result = await playChoose(factory, plan, readChooseLayouts())
    mkdirSync(out, { recursive: true })
    for (const [shot, frame] of result.frames) writeFileSync(join(out, `${shot}.png`), png(frame))
    const seconds = ((performance.now() - start) / 1000).toFixed(0)
    say(
      `${name}: ${String(result.picks.length)} menus picked as the key script, END at frame ${String(result.finishedAt)}, ${seconds} s`,
    )
    if (!hpNumbersShown(result.frames.get(HP_SHOT)))
      throw new Error(`${name}: the near box shows no HP numbers at the first menu`)
    say(
      `${name}: the near box shows its HP numbers; ${String(result.frames.size)} frames in the out folder`,
    )
  })
}

if (import.meta.main) await main()

// npm run wasm:jump -- <battle>[:<turn>,<turn>...]... (#217): does a stream that opens at a turn
// show the scene of the whole replay there? A battle is the id of a test replay, or a hand-made one:
// `hand` and `hand-double` of scripts/wasm-jump-hand.ts, `hand-hp` and `hand-hp-double` of
// scripts/wasm-jump-hand-hp.ts. Without turns it takes every turn. The WebAssembly build (build/wasm/irv-emerald.js) plays the battle whole and then, in a
// fresh module per turn, the stream that src/gen3/jump/ makes, up to the start of the turn after.
// scripts/wasm-jump-compare.ts says what has to be equal. One line per turn goes to stdout, with
// the frame and the time at which the turn starts, and the two pictures of a turn that parts go to
// build/wasm/jump/ as PNG, outside the tracked tree. The run fails on a turn that parts, unless
// the hand-made battle names it as known. Each battle plays in a child of its own (`--play`) under
// the watch of wasm-run-child.ts.
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { runnerImport } from 'vite'

import { errorText, runCliAsync } from './rom-cli.ts'
import { REPO_DIR } from './rom-paths.ts'
import { wasmPaths } from './wasm-compile.ts'
import { compareTurn, type Moments, outcomeOf } from './wasm-jump-compare.ts'
import type * as Plan from './wasm-jump-plan.ts'
import { type Layouts, type Played, playMoments, readLayouts } from './wasm-jump-play.ts'
import { playChild } from './wasm-run-child.ts'
import { frameLine } from './wasm-run-progress.ts'
import { type ModuleFactory, writeFrames } from './wasm-run-hook.ts'
import { readFrame, runPlace } from './wasm-run.ts'

const USAGE = 'usage: npm run wasm:jump -- <battle>[:<turn>,<turn>...]...'

/** The frames of the sound's level at the start of a turn. */
const SOUND_FRAMES = 60

/** A battle and the turns asked for; no turn is every turn. */
export function parseBattle(arg: string): { name: string; turns: number[] } {
  const match = /^([\w-]+)(?::(\d+(?:,\d+)*))?$/.exec(arg)
  if (match?.[1] === undefined) throw new Error(USAGE)
  return { name: match[1], turns: match[2]?.split(',').map(Number) ?? [] }
}

const range = (from: number, length: number) => Array.from({ length }, (_, after) => from + after)

/** The moments of the `length` ops from `from` on; TURN's own, the first, is not compared. */
const momentsFrom = ({ moments }: Played, from: number, length: number): Moments =>
  range(from, length).map((op, after) => (after === 0 ? undefined : moments.get(op)))

/** The level of the sound over the second from `op` on, for the low-HP beep. */
function levelAt({ moments, sound }: Played, op: number): string {
  const frame = moments.get(op)?.frame
  if (frame === undefined) return 'none'
  return (sound.seconds(frame, frame + SOUND_FRAMES - 1)[0] ?? 0).toFixed(4)
}

/** The frames that a cry of the opening sounds into the turn that starts with op `op`. */
function cryInto({ moments, crying }: Played, op: number): number {
  const from = moments.get(op)?.frame ?? 0
  let frame = from
  while (crying.has(frame)) frame++
  return frame - from
}

function writePictures(name: string, turn: number, runs: Readonly<Record<string, Moments>>) {
  const frames = Object.entries(runs).flatMap(([run, moments]) => {
    const words = moments[1]?.words
    return words === undefined
      ? []
      : [[`${name}-${String(turn)}-${run}`, readFrame(words, 0)] as const]
  })
  writeFrames(join(wasmPaths(REPO_DIR).out, 'jump'), new Map(frames))
}

interface Bench {
  readonly name: string
  readonly factory: ModuleFactory
  readonly layouts: Layouts
  readonly whole: Played
}

/** Plays one jump and says how it compares; whether it fails the run. */
async function playJump(jump: Plan.JumpPlan, bench: Bench): Promise<boolean> {
  const { name, factory, layouts, whole } = bench
  const { turn, at, opening, ops, bytes } = jump
  const last = opening + ops.length - 1
  const keep = new Set(range(opening + 1, ops.length - 1))
  const say = (line: string) => process.stdout.write(`${name} turn ${String(turn)}: ${line}\n`)
  let played: Played
  try {
    played = await playMoments(factory, bytes, { keep, last }, layouts)
  } catch (error) {
    say(`FAILED, ${error instanceof Error ? error.message : String(error)}`)
    return true
  }
  const runs = {
    whole: momentsFrom(whole, at, ops.length),
    jump: momentsFrom(played, opening, ops.length),
  }
  const verdict = compareTurn(jump, runs.whole, runs.jump)
  const { word, fails } = outcomeOf(jump, verdict)
  if (verdict.problems.length > 0) writePictures(name, turn, runs)
  const ms = Math.round(played.msAt.get(opening + 1) ?? Number.NaN)
  const levels = `${levelAt(whole, at + 1)}>${levelAt(played, opening + 1)}`
  say(
    `${word}; ${String(opening)} ops, frame ${String(runs.jump[1]?.frame)}, ${String(ms)} ms ` +
      `(module ${String(Math.round(played.readyMs))} ms), sound ${levels}, ` +
      `cry ${String(cryInto(whole, at + 1))}>${String(cryInto(played, opening + 1))} frames` +
      `; problems: ${verdict.problems.join(', ') || 'none'}` +
      `; notes: ${verdict.notes.join(', ') || 'none'}`,
  )
  return fails
}

/**
 * Plays the jumps one after another and counts those that fail. A jump ends before its module
 * prints a frame line, so each one prints its own for the parent's watch.
 */
export async function playEach<T>(
  jumps: readonly T[],
  play: (jump: T) => Promise<boolean>,
  say = (line: string): void => void process.stderr.write(`${line}\n`),
): Promise<number> {
  let failed = 0
  for (const [at, jump] of jumps.entries()) {
    if (await play(jump)) failed += 1
    say(frameLine(at + 1, 0))
  }
  return failed
}

async function playHere(arg: string): Promise<void> {
  const { name, turns } = parseBattle(arg)
  const path = join(REPO_DIR, 'scripts', 'wasm-jump-plan.ts')
  const runner = await runnerImport<typeof Plan>(path, { configFile: false, logLevel: 'silent' })
  const { whole: bytes, jumps } = runner.module.planBattle(name, turns)
  const { module } = runPlace(wasmPaths(REPO_DIR).out)
  const factory = ((await import(pathToFileURL(module).href)) as { default: ModuleFactory }).default
  const layouts = readLayouts()
  const keep = new Set(jumps.flatMap(({ at, ops }) => range(at + 1, ops.length - 1)))
  const whole = await playMoments(factory, bytes, { keep, last: Math.max(...keep) }, layouts)
  const bench = { name, factory, layouts, whole }
  const failed = await playEach(jumps, (jump) => playJump(jump, bench))
  process.stdout.write(`${name}: ${String(jumps.length)} turns, ${failures(failed)}\n`)
}

const failures = (count: number) => `${String(count)} failed`

/** Whether a child's last line counts no failure: its exit code says only that it ran to its end. */
const passed = (stdout: string): boolean => stdout.trimEnd().endsWith(`, ${failures(0)}`)

/** Plays each battle in a child; one that ends badly fails alone. */
async function playAll(battles: readonly string[]): Promise<void> {
  for (const battle of battles) {
    try {
      const args = ['--play', battle]
      const stdout = await playChild(battle, fileURLToPath(import.meta.url), args)
      process.stdout.write(stdout)
      if (!passed(stdout)) process.exitCode = 1
    } catch (error) {
      process.stderr.write(errorText('wasm:jump', error))
      process.exitCode = 1
    }
  }
}

async function main(): Promise<void> {
  await runCliAsync('wasm:jump', async () => {
    const [first, ...rest] = process.argv.slice(2)
    if (first === undefined) throw new Error(USAGE)
    if (first === '--play') await playHere(rest[0] ?? '')
    else {
      const battles = [first, ...rest]
      battles.forEach(parseBattle)
      await playAll(battles)
    }
  })
}

if (import.meta.main) await main()

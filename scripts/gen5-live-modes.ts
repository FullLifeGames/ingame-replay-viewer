// The kinds of the live run (gen5-live.ts): each loads its simulated battle through Vite's module
// runner and gives the run's seed, its context and the loop over the player's acts, and whether it
// plays the battle to its end. Runs under plain Node.
import { join } from 'node:path'

import { runnerImport } from 'vite'

import type * as BarsBattle from './gen5-live-bars-battle.ts'
import { type BarsCtx, playBars } from './gen5-live-bars-steps.ts'
import type * as LiveBattle from './gen5-live-battle.ts'
import type * as ConditionsBattle from './gen5-live-conditions-battle.ts'
import { type ConditionsCtx, playConditions } from './gen5-live-conditions-steps.ts'
import type * as DoubleBattle from './gen5-live-double-battle.ts'
import { playDouble } from './gen5-live-double-steps.ts'
import type * as RandomBattle from './gen5-live-random-battle.ts'
import { lastMenu, playRandom, type RandomCtx } from './gen5-live-random-steps.ts'
import { play } from './gen5-live-single-acts.ts'
import type * as TauntBattle from './gen5-live-taunt-battle.ts'
import type * as TargetsBattle from './gen5-live-targets-battle.ts'
import { playTargets, type TargetsCtx } from './gen5-live-targets-steps.ts'
import type * as TransformBattle from './gen5-live-transform-battle.ts'
import { besideShot, playTransform, type TransformCtx } from './gen5-live-transform-steps.ts'
import type { BaseCtx, Ctx, ModuleLike, RunLike } from './gen5-live-steps.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** Which battle the run plays: the single, with `alike` its team of two alike and a Zoroark, the
 * double, the single of the condition counts, the single of the barred moves, the short double
 * of the targets, the single of the copied moves, or the single of Taunt's words. */
export interface Kind {
  readonly double: boolean
  readonly alike: boolean
  readonly conditions: boolean
  readonly bars: boolean
  readonly targets: boolean
  readonly transform: boolean
  readonly taunt: boolean
  readonly random: boolean
}

/** Plays each act of the run's player. */
async function playAll<Act>(run: RunLike<Act>, play: (act: Act) => Promise<void>): Promise<void> {
  for (let act = run.next(); act !== undefined; act = run.next()) await play(act)
}

/** The context's fields that do not depend on the mode. */
type Rest = Omit<BaseCtx, 'module' | 'run'>

/** What differs between the runs: the battle, its seed and its plays, and whether it plays the
 * battle to its end and the doctored message. */
export interface Mode {
  readonly seed: number
  readonly whole: boolean
  /** The run's context and the loop over the player's acts, for the fields in `rest`. */
  start(rest: Rest): { ctx: BaseCtx; drive: () => Promise<void> }
}

const RUNNER = { configFile: false, logLevel: 'silent' } as const
const scriptPath = (file: string) => join(GEN5_PATHS.repo, 'scripts', file)

async function doubleMode(seed: string | undefined): Promise<Mode> {
  const path = scriptPath('gen5-live-double-battle.ts')
  const { module } = await runnerImport<typeof DoubleBattle>(path, RUNNER)
  const n = seed === undefined ? module.DOUBLE_SEED : Number(seed)
  const run = new module.DoubleRun(n)
  return {
    seed: n,
    whole: true,
    start: (rest) => {
      const ctx: Ctx<typeof run, typeof module> = { ...rest, module, run }
      return { ctx, drive: () => playAll(run, (act) => playDouble(ctx, act)) }
    },
  }
}

async function conditionsMode(seed: string | undefined): Promise<Mode> {
  const path = scriptPath('gen5-live-conditions-battle.ts')
  const { module } = await runnerImport<typeof ConditionsBattle>(path, RUNNER)
  const n = seed === undefined ? module.CONDITIONS_SEED : Number(seed)
  const run = new module.ConditionsRun(n)
  return {
    seed: n,
    whole: false,
    start: (rest) => {
      const ctx: ConditionsCtx = { ...rest, module, run }
      return { ctx, drive: () => playAll(run, (act) => playConditions(ctx, act)) }
    },
  }
}

async function barsMode(seed: string | undefined): Promise<Mode> {
  const path = scriptPath('gen5-live-bars-battle.ts')
  const { module } = await runnerImport<typeof BarsBattle>(path, RUNNER)
  const n = seed === undefined ? module.BARS_SEED : Number(seed)
  const run = new module.BarsRun(n)
  return {
    seed: n,
    whole: false,
    start: (rest) => {
      const ctx: BarsCtx = { ...rest, module, run }
      return { ctx, drive: () => playAll(run, (act) => playBars(ctx, act)) }
    },
  }
}

async function targetsMode(seed: string | undefined): Promise<Mode> {
  const path = scriptPath('gen5-live-targets-battle.ts')
  const { module } = await runnerImport<typeof TargetsBattle>(path, RUNNER)
  const n = seed === undefined ? module.TARGETS_SEED : Number(seed)
  const run = new module.TargetsRun(n)
  return {
    seed: n,
    whole: false,
    start: (rest) => {
      const ctx: TargetsCtx = { ...rest, module, run }
      return { ctx, drive: () => playAll(run, (act) => playTargets(ctx, act)) }
    },
  }
}

async function transformMode(seed: string | undefined): Promise<Mode> {
  const path = scriptPath('gen5-live-transform-battle.ts')
  const { module } = await runnerImport<typeof TransformBattle>(path, RUNNER)
  const n = seed === undefined ? module.TRANSFORM_SEED : Number(seed)
  return transformPlayed(module, new module.TransformRun(n, module.TRANSFORM_PLAN), n)
}

/** The mode of a run of the copied moves' class, `--transform` or `--taunt`. */
function transformPlayed(
  module: ModuleLike,
  run: TransformBattle.TransformRun,
  seed: number,
): Mode {
  return {
    seed,
    whole: false,
    start: (rest) => {
      const ctx: TransformCtx = { ...rest, module, run }
      const drive = async () => {
        await playAll(run, (act) => playTransform(ctx, act))
        await besideShot(ctx)
      }
      return { ctx, drive }
    },
  }
}

async function tauntMode(seed: string | undefined): Promise<Mode> {
  const path = scriptPath('gen5-live-taunt-battle.ts')
  const { module } = await runnerImport<typeof TauntBattle>(path, RUNNER)
  const n = seed === undefined ? module.TAUNT_SEED : Number(seed)
  return transformPlayed(module, new module.TransformRun(n, module.TAUNT_PLAN), n)
}

async function randomMode({ team = 'fox', late = '0' }): Promise<Mode> {
  const path = scriptPath('gen5-live-random-battle.ts')
  const { module } = await runnerImport<typeof RandomBattle>(path, RUNNER)
  if (team !== 'fox' && team !== 'main') throw new Error('gen5-live: --team takes fox or main')
  const run = new module.RandomRun(team, Number(late))
  const SCENES = module.scenesOf(team, Number(late) > 0)
  return {
    seed: run.seed,
    whole: false,
    start: (rest) => {
      const ctx: RandomCtx = { ...rest, module: { ...module, SCENES }, run }
      const drive = async () => {
        await playAll(run, (act) => playRandom(ctx, act))
        await lastMenu(ctx)
      }
      return { ctx, drive }
    },
  }
}

async function singleMode(alike: boolean, seed: string | undefined): Promise<Mode> {
  const { module } = await runnerImport<typeof LiveBattle>(
    scriptPath('gen5-live-battle.ts'),
    RUNNER,
  )
  const n = seed === undefined ? (alike ? module.ALIKE_SEED : module.LIVE_SEED) : Number(seed)
  const run = new module.LiveRun(n, alike)
  const scenes = alike ? module.ALIKE_SCENES : module.SCENES
  return {
    seed: n,
    whole: true,
    start: (rest) => {
      const ctx: Ctx = { ...rest, module: { ...module, SCENES: scenes }, run }
      return { ctx, drive: () => playAll(run, (act) => play(ctx, act)) }
    },
  }
}

/** The mode of the run `kind` names; the seed from `--seed`, or the mode's own. */
export function modeOf(kind: Kind & { team?: string; late?: string }, seed: string | undefined) {
  if (kind.random) return randomMode(kind)
  if (kind.double) return doubleMode(seed)
  if (kind.conditions) return conditionsMode(seed)
  if (kind.targets) return targetsMode(seed)
  if (kind.transform) return transformMode(seed)
  if (kind.taunt) return tauntMode(seed)
  return kind.bars ? barsMode(seed) : singleMode(kind.alike, seed)
}

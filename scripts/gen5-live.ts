// The live run (#177): a simulated battle of @pkmn/sim (gen5-live-battle.ts) played whole in
// Black 2 on the Gen 5 page at `?live=1`, in headless Chromium. The script passes the near
// player's messages to the page as the add-on would, and makes the near player's picks in the
// game's own menus by keys or by touch; the page's choice goes back to the simulator. At every
// menu it reads both parties from main RAM and compares them with the request and the backend.
// The battle holds every scene the dry mode's spec checks: the first menu and a later one
// closed through cmdLimitTime, a refused pick, a late answer, Showdown's own refusal, both party
// lists, Hidden Power and the end. After the end one doctored message changes an earlier line,
// and the page must stop with its sentence. Frames go to the folder `--frames` names, never into
// the tracked tree (ADR 0002). Exit 1 on any miss, a failed run or a request the page must not
// make.
// `--alike` plays the single with two alike and a Zoroark on the player's team (no Species Clause),
// which adds the scenes of two alike sent in and Zoroark's disguise and its end (#199).
// `--double` plays a simulated double instead (gen5-live-double-battle.ts, #199): the player picks
// for both Pokémon through the target screens and the forced pairs, and the run meets the scenes
// of a double (gen5-live-double-acts.ts).
// `--conditions` plays a short single of the condition counts (#202, gen5-live-conditions-battle.ts):
// a foe Taunts, Encores and Wraps the near Blissey, and the run picks a status move under Taunt,
// the same move once it has run down, another move than the encored one and another move after
// Encore's end, and a switch under Wrap and then once it has ended. The verdict of each scene
// comes from the choices the page recorded and its menu, not from a look at the frames, and the
// summary names each scene as met or missed. It plays no battle to its end: it has no scene for
// the winner and the doctored message, and exits 1 on any scene missed.
// `--bars` plays a single of the barred moves (#226, gen5-live-bars-battle.ts) with the same
// verdicts: the game refuses Torment's, Disable's, Heal Block's, Gravity's and a known Imprison's
// move and picks Struggle under Torment by itself, Showdown refuses a sealed move the log never
// showed, and the lines of the moves stopped in their turn play. Frames of those turns go to the
// frames' folder.
// `--targets` plays a short double of four turns (#230, gen5-live-targets-battle.ts): Me First and a
// Ghost's Curse each aim at both foes on the target screen, and at one menu the run taps RUN, which
// Black 2 refuses in its own words, read off the lower screen of its frames. It plays no battle to
// its end either, and exits 1 on any scene missed.
// `--transform` plays a single of copied moves and the Choice lock (#241,
// gen5-live-transform-battle.ts): a Ditto leads with Imposter, Mew uses Transform with a Choice Scarf
// and Blissey mimics a move. At every menu it reads the front's move slots from main RAM against the
// request and the list beside the game against the log so far, the game refuses a copied move under
// each seal and under the lock, and the run takes a frame of the page with the list. It plays no
// battle to its end either, and exits 1 on any scene missed.
// `--random` plays a scripted single of Gen 5's Random Battle (#269, gen5-live-random-battle.ts),
// with no Team Preview: foes join as they show up, by Roar, by choice behind a Zoroark's disguise,
// with Imposter and after knock-outs. At every menu it reads the foe's Pokémon from main RAM against
// the server's and looks for a placeholder in front. `--team main` takes the Ditto for the Zoroark,
// and with `--late <turns>` the page comes to the battle only then. It plays no battle to its end,
// and exits 1 on any scene missed.
// Usage: GEN5_DUMP=<path> node scripts/gen5-live.ts [--frames <dir>] [--seed <n>] [--minutes 90]
//        [--double | --alike | --conditions | --bars | --targets | --transform |
//        --random [--team fox|main] [--late <turns>]]
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Page } from '@playwright/test'
import { runnerImport } from 'vite'

import type * as BarsBattle from './gen5-live-bars-battle.ts'
import { type BarsCtx, playBars } from './gen5-live-bars-steps.ts'
import type * as LiveBattle from './gen5-live-battle.ts'
import type * as ConditionsBattle from './gen5-live-conditions-battle.ts'
import { type ConditionsCtx, playConditions } from './gen5-live-conditions-steps.ts'
import type * as DoubleBattle from './gen5-live-double-battle.ts'
import { playDouble } from './gen5-live-double-steps.ts'
import { misfit } from './gen5-live-flags.ts'
import { playedOnLine, takeBarMisses, waitFrames } from './gen5-live-controls.ts'
import { livePage, shot } from './gen5-live-page.ts'
import type * as RandomBattle from './gen5-live-random-battle.ts'
import { lastMenu, playRandom, type RandomCtx } from './gen5-live-random-steps.ts'
import { play } from './gen5-live-single-acts.ts'
import { type BaseCtx, type Ctx, feed, type RunLike } from './gen5-live-steps.ts'
import type * as TargetsBattle from './gen5-live-targets-battle.ts'
import { playTargets, type TargetsCtx } from './gen5-live-targets-steps.ts'
import type * as TransformBattle from './gen5-live-transform-battle.ts'
import { besideShot, playTransform, type TransformCtx } from './gen5-live-transform-steps.ts'
import { framesIn, miss } from './gen5-live-waits.ts'
import { hook } from './gen5-moment-follow.ts'
import { pickDump, readNumbers, withGen5Page } from './gen5-moment-session.ts'
import { log, sampleLine } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** Frames between two frames of the battle's last blocks, and how many at most. */
const END_EVERY = 90
const END_SHOTS = 40
/** The page's width on a phone, for the frame of its stop. */
const PHONE = { width: 390, height: 844 }

/** Plays the last blocks with a frame every END_EVERY until the page says the battle is over. */
async function ending(ctx: BaseCtx): Promise<void> {
  const live = livePage(ctx.page)
  for (let i = 1; i <= END_SHOTS; i += 1) {
    const now = await live.progress()
    if (now?.phase === 'ended') {
      ctx.seen.add('winner')
      log(`the page says the battle is over: "${await live.status()}"`)
      return
    }
    if (now?.phase === 'stopped' || Date.now() > ctx.deadline) break
    await waitFrames(ctx.page, END_EVERY)
    await shot(ctx.page, ctx.frames, `end-${String(i)}`)
  }
  ctx.misses.push('the page did not reach the end')
}

/** One doctored message changes an earlier line; the page must stop with its sentence and pause
 * the game. */
async function doctored(ctx: BaseCtx): Promise<boolean> {
  const live = livePage(ctx.page)
  await live.receive(ctx.module.LIVE_ROOM, ctx.run.doctored())
  const now = await live.progress()
  const status = await live.status()
  log(
    `after the doctored message: ${now?.phase ?? 'no progress'}; the status line says "${status}"`,
  )
  const frames = await framesIn(ctx.page)
  log(`the game played ${String(frames)} frames after it`)
  await ctx.page.setViewportSize(PHONE)
  await ctx.page.locator('#status').scrollIntoViewIfNeeded()
  await ctx.page.screenshot({ path: join(ctx.frames, 'page-stopped.png') })
  return now?.phase === 'stopped' && status === now.stopped && frames === 0
}

/** Plays each act of the run's player. */
async function playAll<Act>(run: RunLike<Act>, play: (act: Act) => Promise<void>): Promise<void> {
  for (let act = run.next(); act !== undefined; act = run.next()) await play(act)
}

/** The battle from the dump's pick to the doctored message; with `whole` false, to the last act. */
async function battle(
  ctx: BaseCtx,
  dump: string,
  drive: () => Promise<void>,
  whole: boolean,
): Promise<void> {
  const live = livePage(ctx.page)
  await ctx.page.waitForFunction(
    () => (globalThis as { gen5?: { live?: unknown } }).gen5?.live !== undefined,
  )
  await feed(ctx)
  log(`fed ${String(ctx.fed)} messages; the page: ${JSON.stringify(await live.progress())}`)
  await pickDump(ctx.page, dump)
  await hook(ctx.page).uncapped()
  await drive()
  await feed(ctx)
  ctx.run.endScenes(ctx.numbers)
  if (!whole) return
  await ending(ctx)
  for (const scene of ctx.run.shown()) ctx.seen.add(scene)
  if (await doctored(ctx)) ctx.seen.add('stop')
  else ctx.misses.push('the page did not stop after the doctored message')
}

/** The run's summary; 0 when every scene came and nothing missed. */
function summary(ctx: BaseCtx, whole: boolean): number {
  const want = [...ctx.module.SCENES, ...(whole ? ['stop'] : [])]
  const lacking = want.filter((scene) => !ctx.seen.has(scene))
  log(
    `turns ${String(ctx.run.turn())}, menus ${String(ctx.menus)}, keys ${String(ctx.keys)}, taps ${String(ctx.taps)}`,
  )
  log(
    `parties as the request and the backend at ${String(ctx.parties.same)} of ${String(ctx.parties.checked)} menus`,
  )
  for (const scene of want) log(`scene ${scene}: ${ctx.seen.has(scene) ? 'met' : 'MISSED'}`)
  log(`scenes met: ${[...ctx.seen].join(', ')}; lacking: ${lacking.join(', ') || 'none'}`)
  log(playedOnLine())
  for (const bar of takeBarMisses()) miss(ctx, bar)
  log(`misses: ${String(ctx.misses.length)}`)
  return lacking.length === 0 && ctx.misses.length === 0 ? 0 : 1
}

/** Which battle the run plays: the single, with `alike` its team of two alike and a Zoroark, the
 * double, the single of the condition counts, the single of the barred moves, the short double
 * of the targets, or the single of the copied moves. */
interface Kind {
  readonly double: boolean
  readonly alike: boolean
  readonly conditions: boolean
  readonly bars: boolean
  readonly targets: boolean
  readonly transform: boolean
  readonly random: boolean
}

/** The context's fields that do not depend on the mode. */
type Rest = Omit<BaseCtx, 'module' | 'run'>

/** What differs between the runs: the battle, its seed and its plays, and whether it plays the
 * battle to its end and the doctored message. */
interface Mode {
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
  const run = new module.TransformRun(n)
  return {
    seed: n,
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
function modeOf(kind: Kind & { team?: string; late?: string }, seed: string | undefined) {
  if (kind.random) return randomMode(kind)
  if (kind.double) return doubleMode(seed)
  if (kind.conditions) return conditionsMode(seed)
  if (kind.targets) return targetsMode(seed)
  if (kind.transform) return transformMode(seed)
  return kind.bars ? barsMode(seed) : singleMode(kind.alike, seed)
}

/** The flags that name a kind of run. */
const KINDS = ['double', 'alike', 'conditions', 'bars', 'targets', 'transform', 'random'] as const

/** The kind's flag as given on the command line, for the log's first line. */
const kindName = (kind: Kind): string => {
  const names = KINDS.filter((name) => kind[name])
  return names.length > 0 ? ` (${names.join(', ')})` : ''
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      frames: { type: 'string', default: join(GEN5_PATHS.frames, 'live') },
      seed: { type: 'string' },
      minutes: { type: 'string', default: '90' },
      double: { type: 'boolean', default: false },
      alike: { type: 'boolean', default: false },
      conditions: { type: 'boolean', default: false },
      bars: { type: 'boolean', default: false },
      targets: { type: 'boolean', default: false },
      transform: { type: 'boolean', default: false },
      random: { type: 'boolean', default: false },
      team: { type: 'string' },
      late: { type: 'string' },
    },
  })
  const unfit = misfit(values)
  if (unfit !== undefined) throw new Error(`gen5-live: ${unfit}`)
  const dump = process.env.GEN5_DUMP
  if (!dump) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  if (KINDS.filter((kind) => values[kind]).length > 1) {
    const flags = '--double, --alike, --conditions, --bars, --targets, --transform and --random'
    throw new Error(`gen5-live: ${flags} do not go together`)
  }
  const mode = await modeOf(values, values.seed)
  const { seed } = mode
  mkdirSync(values.frames, { recursive: true })
  const name = `gen5-live${kindName(values)}`
  log(`${name}: seed ${String(seed)}, ${values.minutes} minutes; ${sampleLine()}`)
  const deadline = Date.now() + Number(values.minutes) * 60_000
  await withGen5Page('?live=1', async (page: Page) => {
    const { ctx, drive } = mode.start({
      page,
      numbers: readNumbers(),
      frames: values.frames,
      deadline,
      seen: new Set(),
      misses: [],
      at: {},
      fed: 0,
      menus: 0,
      keys: 0,
      taps: 0,
      parties: { checked: 0, same: 0 },
    })
    try {
      await battle(ctx, dump, drive, mode.whole)
    } catch (error) {
      ctx.misses.push((error as Error).message)
      log(`stopped: ${(error as Error).message}`)
    }
    return summary(ctx, mode.whole)
  })
}

if (import.meta.main) await main()

// The live run (#177): a simulated battle of @pkmn/sim (gen5-live-battle.ts) played whole in
// Black 2 on the Gen 5 page at `?live=1`, in headless Chromium. The script passes the near
// player's messages to the page as the add-on would, and makes the near player's picks in the
// game's own menus by keys or by touch; the page's choice goes back to the simulator. At every
// menu it reads both parties from main RAM and compares them with the request and the backend.
// The battle holds every scene the dry mode's spec checks: the first menu closed by keys, a later
// one through cmdLimitTime, a refused pick, a late answer, Showdown's own refusal, both party
// lists, Hidden Power and the end. After the end one doctored message changes an earlier line,
// and the page must stop with its sentence. Frames go to the folder `--frames` names, never into
// the tracked tree (ADR 0002). Exit 1 on any miss, a failed run or a request the page must not
// make.
// Usage: GEN5_DUMP=<path> node scripts/gen5-live.ts [--frames <dir>] [--seed <n>] [--minutes 90]
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Page } from '@playwright/test'
import { runnerImport } from 'vite'

import type * as LiveBattle from './gen5-live-battle.ts'
import { livePage, shot, waitFrames } from './gen5-live-page.ts'
import { type Ctx, feed, play } from './gen5-live-steps.ts'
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
async function ending(ctx: Ctx): Promise<void> {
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

/** One doctored message changes an earlier line; the page must stop with its sentence. */
async function doctored(ctx: Ctx): Promise<boolean> {
  const live = livePage(ctx.page)
  await live.receive(ctx.module.LIVE_ROOM, ctx.run.doctored())
  const now = await live.progress()
  const status = await live.status()
  log(
    `after the doctored message: ${now?.phase ?? 'no progress'}; the status line says "${status}"`,
  )
  await ctx.page.setViewportSize(PHONE)
  await ctx.page.locator('#status').scrollIntoViewIfNeeded()
  await ctx.page.screenshot({ path: join(ctx.frames, 'page-stopped.png') })
  return now?.phase === 'stopped' && status === now.stopped
}

/** The battle from the dump's pick to the doctored message. */
async function battle(ctx: Ctx, dump: string): Promise<void> {
  const live = livePage(ctx.page)
  await ctx.page.waitForFunction(
    () => (globalThis as { gen5?: { live?: unknown } }).gen5?.live !== undefined,
  )
  await feed(ctx)
  log(`fed ${String(ctx.fed)} messages; the page: ${JSON.stringify(await live.progress())}`)
  await pickDump(ctx.page, dump)
  await hook(ctx.page).uncapped()
  for (let act = ctx.run.next(); act !== undefined; act = ctx.run.next()) await play(ctx, act)
  await feed(ctx)
  ctx.run.endScenes()
  await ending(ctx)
  if (ctx.run.scenes.has('farNoMove')) ctx.seen.add('farNoMove')
  if (await doctored(ctx)) ctx.seen.add('stop')
  else ctx.misses.push('the page did not stop after the doctored message')
}

/** The run's summary; 0 when every scene came and nothing missed. */
function summary(ctx: Ctx): number {
  const want = [...ctx.module.SCENES, 'stop']
  const lacking = want.filter((scene) => !ctx.seen.has(scene))
  log(
    `turns ${String(ctx.run.turn())}, menus ${String(ctx.menus)}, keys ${String(ctx.keys)}, taps ${String(ctx.taps)}`,
  )
  log(
    `parties as the request and the backend at ${String(ctx.parties.same)} of ${String(ctx.parties.checked)} menus`,
  )
  log(`scenes met: ${[...ctx.seen].join(', ')}; lacking: ${lacking.join(', ') || 'none'}`)
  log(`misses: ${String(ctx.misses.length)}`)
  return lacking.length === 0 && ctx.misses.length === 0 ? 0 : 1
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      frames: { type: 'string', default: join(GEN5_PATHS.frames, 'live') },
      seed: { type: 'string' },
      minutes: { type: 'string', default: '90' },
    },
  })
  const dump = process.env.GEN5_DUMP
  if (!dump) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  const path = join(GEN5_PATHS.repo, 'scripts', 'gen5-live-battle.ts')
  const runner = { configFile: false, logLevel: 'silent' } as const
  const { module } = await runnerImport<typeof LiveBattle>(path, runner)
  const seed = values.seed === undefined ? module.LIVE_SEED : Number(values.seed)
  mkdirSync(values.frames, { recursive: true })
  log(`gen5-live: seed ${String(seed)}, ${values.minutes} minutes; ${sampleLine()}`)
  const deadline = Date.now() + Number(values.minutes) * 60_000
  await withGen5Page('?live=1', async (page: Page) => {
    const ctx: Ctx = {
      page,
      module,
      run: new module.LiveRun(seed),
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
    }
    try {
      await battle(ctx, dump)
    } catch (error) {
      ctx.misses.push((error as Error).message)
      log(`stopped: ${(error as Error).message}`)
    }
    return summary(ctx)
  })
}

if (import.meta.main) await main()

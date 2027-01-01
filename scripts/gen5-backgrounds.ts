// Every battle background of the set on screen in Black 2 (#161): the game boots once to the park,
// and from the state there each background plays its battle's opening up to the action menu, in
// one browser session. Each mark's frame goes to build/gen5/frames/background-<name>-<mark>.png
// (gitignored, ADR 0002). Exit 1 when a battle does not reach its menu, beside the page's own
// rules (gen5-moment-session.ts' withGen5Page).
// With --change one battle changes its scenery from one background to the next in the running game
// (#273, gen5-scenery-run.ts); --replay gives a single or a double.
// --pose beside it takes the pictures of the places there (gen5-scenery-pose.ts).
// Usage: GEN5_DUMP=<path> node scripts/gen5-backgrounds.ts [--replay <id>] [--background <name>]...
// [--hide-disc] [--change [--pose places|turns|hand]] [--minutes 90].
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Page } from '@playwright/test'

import { PLACES } from '../src/gen5/background.ts'
import type { RunPlan } from '../src/gen5/hook.ts'
import { entryRun } from '../src/gen5/replay-run.ts'
import {
  atPark,
  backgroundRun,
  type BackgroundsOptions,
  frameLabel,
  PARK,
  type ParkState,
  readBackgroundsOptions,
} from './gen5-backgrounds-plan.ts'
import { follow, hashed, hook, logReport } from './gen5-moment-follow.ts'
import { bootRun, readNumbers, readRoutine, withGen5Page } from './gen5-moment-session.ts'
import { momentTeam } from './gen5-moment-team.ts'
import { log, sampleLine } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { playPoses } from './gen5-scenery-pose.ts'
import { playChanges } from './gen5-scenery-run.ts'

const BOOT = 'backgrounds'

type Entry = ReturnType<typeof entryRun>

/** The direct entry of the test replay on a background, with its line on the disc. */
async function entriesOf(options: BackgroundsOptions): Promise<(background: string) => Entry> {
  const numbers = readNumbers()
  const { replay } = await momentTeam(options.team, numbers)
  if (replay === undefined) throw new Error(`the test replay ${options.team.id} gave no blocks`)
  const routine = readRoutine()
  return (background) =>
    entryRun({ ...replay, background }, numbers, routine, { disc: options.disc })
}

/** Boots the game to the park and gives the state there; undefined when the run failed. */
async function parked(page: Page, dump: string, plan: RunPlan, deadlineMs: number) {
  const ended = await bootRun(page, dump, atPark(plan), { label: BOOT, deadlineMs })
  const report = await hashed(page, ended)
  logReport(report)
  const at = report.marks.findLast((each) => each.name === PARK)
  if (report.status !== 'done' || at === undefined) return undefined
  const bytes = readFileSync(join(GEN5_PATHS.states, `${BOOT}-${PARK}.state`))
  return { state: bytes.toString('base64'), stateSha: at.ramSha, startFrame: at.frame }
}

/** Plays a background's battle from the park to the action menu; false when it did not get there. */
async function shown(page: Page, background: string, run: Entry, deadlineMs: number) {
  const { plan, disc } = run
  const known = (await hook(page).runReport()).marks.length
  await hook(page).queueRun(plan)
  const report = await follow(page, frameLabel(background), deadlineMs, known)
  const failed = report.status === 'done' ? '' : `: ${report.failed ?? 'past the deadline'}`
  const load = report.loadCheck ?? 'no load check'
  log(`background ${background}: ${report.status}${failed}; ${load}; ${disc}`)
  return report.status === 'done'
}

async function play(page: Page, dump: string, options: BackgroundsOptions): Promise<number> {
  const { backgrounds, deadlineMs } = options
  const entryOn = await entriesOf(options)
  const park: ParkState | undefined = await parked(
    page,
    dump,
    entryOn(PLACES[0][0]).plan,
    deadlineMs,
  )
  if (park === undefined) return 1
  const missing: string[] = []
  for (const background of backgrounds) {
    const entry = entryOn(background)
    const run = { ...entry, plan: backgroundRun(entry.plan, park) }
    if (!(await shown(page, background, run, deadlineMs))) missing.push(background)
  }
  log(
    `backgrounds: ${String(backgrounds.length - missing.length)} of ${String(backgrounds.length)}`,
  )
  if (missing.length > 0) log(`not shown: ${missing.join(', ')}`)
  return missing.length > 0 ? 1 : 0
}

async function main(): Promise<void> {
  const options = readBackgroundsOptions(process.argv.slice(2), Date.now())
  const dump = process.env.GEN5_DUMP
  if (!dump) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  log(`gen5-backgrounds: ${JSON.stringify(options)}; ${sampleLine()}`)
  const changes = options.pose === undefined ? playChanges : playPoses
  const run = options.change ? changes : play
  await withGen5Page('', (page) => run(page, dump, options))
}

if (import.meta.main) await main()

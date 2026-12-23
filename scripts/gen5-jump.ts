// Jumps to turns of a test replay in Black 2 (#223): the direct entry from power-on, the opening to
// turn 1, whose state the page keeps, then a jump to each of --turns in their order, each from that
// state: the catch-up under the game's own skip, the turn's start and --play blocks. A jump queued
// while the one before still plays drops it. At each arrival and after each block played, both
// parties' order and HP are held to the replay's (gen5-jump-check.ts), and the load of the kept
// state to the copy of main RAM kept with it. The log gives each jump's frames and seconds; the
// frames of the marks go under build/gen5/frames/ (gitignored, ADR 0002). Exit 1 on a run that fails
// or does not arrive, on a load that differs, on a party or an HP that differs, a request the page
// must not make or storage left behind (gen5-moment-session.ts' withGen5Page).
// Turn 0 plays the opening again from the state kept at the park, then the replay from its
// beginning. With --settle <frames> every jump waits that long, a jump to turn 1 is pictured all
// the way, and the page's sound and pause are logged (gen5-jump-settle.ts).
// Usage: GEN5_DUMP=<path> node scripts/gen5-jump.ts --replay <id> --turns <n,…> [--play 2]
// [--near p1|p2] [--minutes 30] [--settle <frames>].
import type { Page } from '@playwright/test'

import { jumpTo } from '../src/gen5/backend/jump.ts'
import type { Gen5Replay } from '../src/gen5/backend/replay.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import type { Gen5Global, MarkRecord, RunPlan, RunReport } from '../src/gen5/hook.ts'
import { jumpRun, nearClient } from '../src/gen5/jump-run.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import { HP_BEFORE } from '../src/gen5/replay-plan.ts'
import { againRun, entryRun, playRun } from '../src/gen5/replay-run.ts'
import { type JumpOptions, readJumpOptions } from './gen5-jump-args.ts'
import { arrivalChecks, jumpFigures } from './gen5-jump-check.ts'
import { logSoundAndPause, settlePictures } from './gen5-jump-settle.ts'
import { follow, hook, logReport, POLL_MS, saveMark } from './gen5-moment-follow.ts'
import { hpRefs } from './gen5-moment-hp.ts'
import { partyRefs } from './gen5-moment-party.ts'
import { type Battle, readBattle } from './gen5-moment-read.ts'
import { bootRun, readNumbers, readRoutine, withGen5Page } from './gen5-moment-session.ts'
import { momentTeam } from './gen5-moment-team.ts'
import { log, sampleLine } from './gen5-page.ts'

type Team = Awaited<ReturnType<typeof momentTeam>>

/** What the run holds once the opening stands: the battle, the near client, the kept state's frame
 * and the replay. */
interface Standing {
  team: Team
  replay: Gen5Replay
  numbers: Bw2Numbers
  options: JumpOptions
  battle: Battle
  client: number
  frame: number
  /** The entry's run, whose part after the park plays the opening again. */
  entry: RunPlan
}

/** The direct entry and the opening to turn 1, whose state the page keeps. */
async function toTurnOne(
  page: Page,
  dump: string,
  base: Omit<Standing, 'battle' | 'client' | 'frame' | 'entry'>,
) {
  const { replay, numbers, options, team } = base
  const until = { label: options.label, deadlineMs: options.deadlineMs }
  const entry = entryRun(replay, numbers, readRoutine()).plan
  const first = await bootRun(page, dump, entry, until)
  logReport(first)
  if (first.status !== 'done') throw new Error('the entry did not end')
  await hook(page).uncapped()
  const base64 = await hook(page).readBytes(MAIN_RAM_START, MAIN_RAM_SIZE)
  const ram = new Uint8Array(Buffer.from(base64, 'base64'))
  const battle = readBattle(ram, numbers, team.written)
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength)
  const read32 = (address: number) => view.getUint32(address - MAIN_RAM_START, true)
  const client = nearClient(numbers, replay.style, battle.server, read32)
  const turn = options.turns[0]
  await hook(page).queueRun(
    playRun(replay, numbers, { adapter: battle.adapter, marks: first.marks, turn }),
  )
  const opening = await follow(page, until.label, until.deadlineMs, first.marks.length)
  logReport(opening)
  const kept = opening.marks.findLast((mark) => mark.name === HP_BEFORE)
  if (opening.status !== 'done' || !kept) throw new Error('the opening did not reach turn 1')
  return { ...base, battle, client, frame: kept.frame, entry }
}

/** Queues `plan` in one call with the count of the marks before it, so that every later mark is of
 * its run: a queued run from a state drops the run in hand. */
const queueFrom = (page: Page, plan: RunPlan) =>
  page.evaluate((queued) => {
    const { gen5 } = globalThis as unknown as Gen5Global
    gen5.queueRun(queued)
    return gen5.runReport().marks.length
  }, plan)

/** Follows a jump's run until the mark `last` or its end, each new mark's frame written. */
async function followJump(page: Page, known: number, last: string, until: JumpOptions) {
  const marks: MarkRecord[] = []
  let report: RunReport
  do {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS / 5))
    report = await hook(page).runReport()
    for (const record of report.marks.slice(known + marks.length)) {
      marks.push(record)
      await saveMark(page, record, until.label)
    }
    if (Date.now() > until.deadlineMs) break
  } while (
    !marks.some((mark) => mark.name === last) &&
    report.status !== 'done' &&
    report.status !== 'failed'
  )
  return { report, marks }
}

/** Turn 0: the opening again from the park, then the replay from its beginning. */
async function again(page: Page, at: Standing, i: number): Promise<boolean> {
  const { replay, numbers, options, battle } = at
  const name = `run ${String(i + 1)} from the park`
  const label = { ...options, label: `${options.label}-${String(i + 1)}-t0` }
  const opening = await followJump(page, await queueFrom(page, againRun(at.entry)), 'none', label)
  log(`${name}: the entry ${opening.report.status}`)
  if (opening.report.status !== 'done') return false
  const marks = opening.report.marks
  const plan = playRun(replay, numbers, { adapter: battle.adapter, marks, now: true })
  const last = replay.blocks[options.play - 1]
  const awaited = last ? `${last.name}-answered` : HP_BEFORE
  const played = await followJump(page, await queueFrom(page, plan), awaited, label)
  const arrived = played.marks.some((mark) => mark.name === awaited)
  log(`${name}: ${played.report.status}; ${arrived ? 'played' : 'did not play'} ${awaited}`)
  return arrived && played.report.status !== 'failed'
}

/** The pictures of a jump to turn 1 while it settles, when the run measures. */
async function measure(page: Page, { options, frame }: Standing, label: string): Promise<void> {
  if (options.settle === undefined) return
  await settlePictures(page, label, { frame, frames: options.settle })
}

/** One jump: queued, followed, checked and logged; false on anything that differs or fails. */
async function jump(page: Page, at: Standing, turn: number, i: number): Promise<boolean> {
  const { replay, numbers, options, battle, team } = at
  const start = { adapter: battle.adapter, client: at.client, settle: options.settle }
  const { plan, jump: to } = jumpRun(replay, { turns: team.turns, turn }, numbers, start)
  const markRefs = [...partyRefs(battle, numbers), ...hpRefs(battle, numbers)]
  const last = replay.blocks[to.from + options.play - 1]
  const name = `jump ${String(i + 1)} to turn ${String(turn)}`
  log(
    `${name}: block ${String(to.from)} of the replay, catch-up ${String(to.blocks.length)} blocks`,
  )
  const pressed = Date.now()
  const known = await queueFrom(page, { ...plan, markRefs })
  const awaited = last ? `${last.name}-answered` : 'last-scene'
  const labelled = { ...options, label: `${options.label}-${String(i + 1)}-t${String(turn)}` }
  if (to.from === 0) await measure(page, at, labelled.label)
  const { report, marks } = await followJump(page, known, awaited, labelled)
  const figures = jumpFigures(marks, at.frame)
  const load = report.loadCheck ?? 'no load check'
  const took = ((Date.now() - pressed) / 1000).toFixed(1)
  log(
    `${name}: ${report.status}; ${JSON.stringify(figures)}; ${took} s with its ${String(options.play)} blocks from the press; skipped frames ${String(report.jumps)}; ${load}`,
  )
  if (report.failed !== undefined) log(`${name}: failed: ${report.failed}`)
  const read = { marks, start: battle.parties, orders: team.orders, written: replay.parties }
  const checks = arrivalChecks({ blocks: replay.blocks, from: to.from, play: options.play }, read)
  for (const line of checks.lines) log(`${name}: ${line}`)
  const loaded = load.startsWith('main RAM after the load equals')
  return checks.ok && loaded && figures !== undefined && report.status !== 'failed'
}

async function play(page: Page, dump: string, options: JumpOptions, numbers: Bw2Numbers) {
  const team = await momentTeam(options.team, numbers)
  const { replay } = team
  if (!replay) throw new Error(`the test replay ${options.team.id} gave no blocks`)
  // A turn past the last one stops here, before the game starts.
  for (const turn of options.turns)
    if (turn > 0) jumpTo(replay, { turns: team.turns, turn }, numbers)
  const standing = await toTurnOne(page, dump, { team, replay, numbers, options })
  if (options.settle !== undefined) await logSoundAndPause(page)
  const passed: boolean[] = []
  for (const [i, turn] of options.turns.entries()) {
    const one = turn === 0 ? again(page, standing, i) : jump(page, standing, turn, i)
    passed.push(await one)
  }
  const off = passed.filter((ok) => !ok).length
  log(`jumps: ${String(passed.length)}, ${String(off)} off`)
  return off === 0 ? 0 : 1
}

async function main(): Promise<void> {
  const options = readJumpOptions(process.argv.slice(2), Date.now())
  const dump = process.env.GEN5_DUMP
  if (!dump) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  log(`gen5-jump: ${JSON.stringify(options)}; ${sampleLine()}`)
  const numbers = readNumbers()
  await withGen5Page('', (page) => play(page, dump, options, numbers))
}

if (import.meta.main) await main()

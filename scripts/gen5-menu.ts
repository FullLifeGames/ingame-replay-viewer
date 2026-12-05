// The menu spike (#175): a hand-made battle of six turns (gen5-menu-battle.ts) in which the player
// picks in Black 2's own menus. From the first action menu on the server stays held, and each
// choice is one round: the menu opens by its adapter command, the keys pick, the script reads the
// pick from main RAM and compares it by name with the table, and the blocks it leads to play. A
// menu that no pick answered gets the keys once more after three presses of B. It writes frames of
// each menu under build/gen5/frames/ (gitignored, ADR 0002). Exit 1 on a pick that differs, a
// failed run or a request the page must not make. Thrown away, or kept by #177's word.
// Usage: GEN5_DUMP=<path> node scripts/gen5-menu.ts [--until <choices>] [--label menu]
// [--minutes 60].
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Page } from '@playwright/test'
import { runnerImport } from 'vite'

import { holdWrites } from '../src/gen5/adapter.ts'
import { nameOfNumber } from '../src/gen5/backend/names.ts'
import { partyMons } from '../src/gen5/battle-mons.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import type { RunReport } from '../src/gen5/hook.ts'
import { type Button, mark, type MacroStep, press, wait } from '../src/gen5/macro.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import { openMenu, readPick } from '../src/gen5/menu.ts'
import type { ReadRam } from '../src/gen5/ram-check.ts'
import { answered, type BlockSetup, blockSteps } from '../src/gen5/replay-plan.ts'
import { entryRun } from '../src/gen5/replay-run.ts'
import type * as MenuBattle from './gen5-menu-battle.ts'
import { follow, hook, logReport } from './gen5-moment-follow.ts'
import { type Battle, readBattle } from './gen5-moment-read.ts'
import {
  bootRun,
  readNumbers,
  readRoutine,
  type RunUntil,
  watchOf,
  withGen5Page,
} from './gen5-moment-session.ts'
import { log, sampleLine } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** Frames from a menu's command to its first key, after a key, and after an A, which may open the
 * next screen; and the frames the client may take to answer the last key. */
const OPEN_FRAMES = 180
const KEY_FRAMES = 30
const SCREEN_FRAMES = 150
const ANSWER_FRAMES = 600
/** Frames between two frames of a menu while it opens or closes, and of a block. */
const MENU_EVERY = 60
const BLOCK_EVERY = 120

/** What the whole run plays with. */
interface Run {
  page: Page
  numbers: Bw2Numbers
  battle: Battle
  setup: BlockSetup
  until: RunUntil
  /** The marks of the session's earlier runs, which the page's report keeps. */
  known: number
}

type Update = MenuBattle.Update

/** Each key alone, then the frames its screen may take and a frame of it. */
const keySteps = (name: string, keys: readonly Button[]): MacroStep[] =>
  keys.flatMap((key, i) => [
    press(key),
    wait(key === 'A' && i < keys.length - 1 ? SCREEN_FRAMES : KEY_FRAMES),
    mark(`${name}-key${String(i + 1)}-${key}`),
  ])

/** The wait for the player's pick, after the last key. */
const pickedStep = (setup: BlockSetup, name: string): MacroStep => ({
  kind: 'until',
  name: `${name}-picked`,
  checks: [answered(setup)],
  holdFor: 1,
  limit: ANSWER_FRAMES,
  markEvery: MENU_EVERY,
})

/** The steps that open the update's menu: the hold for the game's own first menu, else the front's
 * PP and the menu's command. */
function openSteps({ numbers, setup }: Run, at: number, { menu, pp }: Update): MacroStep[] {
  const { adapter } = setup
  if (at === 0) return [{ kind: 'write', name: 'hold', writes: holdWrites(numbers, adapter) }]
  const name = `pp${String(at + 1)}`
  const open = openMenu(numbers, adapter, menu)
  return [
    ...(pp.length === 0 ? [] : blockSteps(setup, { name, commands: pp })),
    { kind: 'write', name: `menu-${menu}`, writes: open },
  ]
}

/** Queues `steps` from the next frame and follows them to their end. */
async function played(run: Run, steps: MacroStep[]): Promise<RunReport> {
  const { page, numbers, battle, until } = run
  const plan = { steps, startFrame: 0, watch: watchOf(numbers, battle), stateMarks: [] }
  await hook(page).queueRun(plan)
  const report = await follow(page, until.label, until.deadlineMs, run.known)
  run.known = report.marks.length
  if (report.status !== 'done') log(`run ${report.status}: ${report.failed ?? 'no reason'}`)
  return report
}

/** Opens the update's menu and presses its keys; once more after three B when no pick answers. */
async function picked(run: Run, at: number, update: Update): Promise<boolean> {
  const name = `c${String(at + 1)}`
  const opening = Array.from({ length: OPEN_FRAMES / MENU_EVERY }, (_, i) => [
    wait(MENU_EVERY),
    mark(`${name}-open${String(i + 1)}`),
  ]).flat()
  const keys = (label: string) => [...keySteps(label, update.keys), pickedStep(run.setup, label)]
  const first = await played(run, [...openSteps(run, at, update), ...opening, ...keys(name)])
  if (first.status === 'done') return true
  const again = `${name}-again`
  const back = keySteps(`${again}-back`, ['B', 'B', 'B'])
  return (await played(run, [...back, wait(SCREEN_FRAMES), ...keys(again)])).status === 'done'
}

/** A reader over a copy of main RAM. */
async function ramOf(page: Page): Promise<{ ram: Uint8Array; read: ReadRam }> {
  const base64 = await hook(page).readBytes(MAIN_RAM_START, MAIN_RAM_SIZE)
  const ram = new Uint8Array(Buffer.from(base64, 'base64'))
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength)
  const read: ReadRam = (address, width) => {
    const at = address - MAIN_RAM_START
    if (width === 1) return view.getUint8(at)
    return width === 2 ? view.getUint16(at, true) : view.getUint32(at, true)
  }
  return { ram, read }
}

/** The player's pick by name, as the table gives it: `move Surf`, `switch Flygon`. */
async function pickName({ page, numbers, battle }: Run): Promise<string> {
  const { read } = await ramOf(page)
  const pick = readPick(numbers, battle.adapter, read)
  if (pick.kind === 'none') return 'no pick'
  if (pick.kind === 'move') return `move ${nameOfNumber('move', pick.move) ?? '?'}`
  const mons = partyMons(read, battle.server, numbers.battle, battle.parties.near.client)
  return `switch ${nameOfNumber('species', mons[pick.slot]?.species ?? 0) ?? '?'}`
}

/** One choice: its menu, its pick against the table and its blocks; undefined when a run failed. */
async function choice(run: Run, at: number, update: Update): Promise<boolean | undefined> {
  const head = `choice ${String(at + 1)} (${update.menu})`
  if (!(await picked(run, at, update))) {
    log(`${head}: no pick; expected ${update.pick}`)
    return undefined
  }
  const read = await pickName(run)
  const right = read === update.pick
  log(`${head}: read ${read}, ${right ? 'as picked' : `expected ${update.pick}`}`)
  const setup = { ...run.setup, markEvery: BLOCK_EVERY }
  const blocks = update.blocks.flatMap((block) => blockSteps(setup, block))
  const { status } = await played(run, [...blocks, mark(`c${String(at + 1)}-played`)])
  return status === 'done' ? right : undefined
}

async function play(page: Page, dump: string, until: RunUntil, choices: number): Promise<number> {
  const numbers = readNumbers()
  const path = join(GEN5_PATHS.repo, 'scripts', 'gen5-menu-battle.ts')
  const options = { configFile: false, logLevel: 'silent' } as const
  const { module } = await runnerImport<typeof MenuBattle>(path, options)
  const { replay, updates } = module.menuBattle(numbers)
  const first = await bootRun(page, dump, entryRun(replay, numbers, readRoutine()).plan, until)
  logReport(first)
  if (first.status !== 'done') return 1
  await hook(page).uncapped()
  const battle = readBattle((await ramOf(page)).ram, numbers, replay.parties)
  const setup = { adapterNumbers: numbers, table: numbers, adapter: battle.adapter }
  const run: Run = { page, numbers, battle, setup, until, known: first.marks.length }
  let right = 0
  for (const [at, update] of updates.slice(0, choices).entries()) {
    const result = await choice(run, at, update)
    if (result === undefined) break
    if (result) right += 1
  }
  log(`${String(right)} of ${String(choices)} choices read back as picked`)
  return right === choices ? 0 : 1
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      until: { type: 'string', default: '6' },
      label: { type: 'string', default: 'menu' },
      minutes: { type: 'string', default: '60' },
    },
  })
  const dump = process.env.GEN5_DUMP
  if (!dump) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  log(`gen5-menu: ${JSON.stringify(values)}; ${sampleLine()}`)
  const until = { label: values.label, deadlineMs: Date.now() + Number(values.minutes) * 60_000 }
  await withGen5Page('', (page) => play(page, dump, until, Number(values.until)))
}

if (import.meta.main) await main()

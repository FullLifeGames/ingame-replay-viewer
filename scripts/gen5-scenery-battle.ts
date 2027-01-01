// The battle that the runs of the scenery stand in (#273, gen5-scenery-run.ts and
// gen5-scenery-pose.ts): one test replay's battle, entered once and held at its first menu, with
// its blocks, its menus, its last pick, and a reading of what a change must leave as it was.
import type { Page } from '@playwright/test'

import { holdWrites } from '../src/gen5/adapter.ts'
import { clientOf } from '../src/gen5/backend/slots.ts'
import type { Gen5Block, Gen5Replay } from '../src/gen5/backend/replay.ts'
import { findServers, partyMons } from '../src/gen5/battle-mons.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { menuActions, nearClientAt } from '../src/gen5/jump-run.ts'
import { closeRun, roundRun } from '../src/gen5/live-plan.ts'
import { mark, type MacroStep, press, wait } from '../src/gen5/macro.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import { openMenu, readPicks } from '../src/gen5/menu.ts'
import type { RunPlan } from '../src/gen5/hook.ts'
import type { SceneryBuild } from '../src/gen5/scenery-order.ts'
import { entryRun, playerAdapter } from '../src/gen5/replay-run.ts'
import type { BackgroundsOptions } from './gen5-backgrounds-plan.ts'
import { listedReader } from './gen5-bw2-source.ts'
import { structLayout } from './gen5-bw2-struct.ts'
import { follow, hook, logReport } from './gen5-moment-follow.ts'
import { bootRun, readNumbers, readRoutine } from './gen5-moment-session.ts'
import { momentTeam } from './gen5-moment-team.ts'
import { log } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import {
  CLIENT_WORDS,
  lastPickSteps,
  pickProblems,
  pressed,
  type SceneryReading,
} from './gen5-scenery-plan.ts'
import { VIEW_SOURCES, type ViewInput, viewReading } from './gen5-scenery-view.ts'

/** Frames a menu takes to open. */
const MENU_FRAMES = 90

/** Frames after the press that wakes the first menu's cursor. */
const WAKE_FRAMES = 20

/** The battle that stands at its menu, and what a change needs of it. */
export interface Standing {
  page: Page
  numbers: Bw2Numbers
  build: SceneryBuild
  replay: Gen5Replay
  options: BackgroundsOptions
  label: string
  adapter: number
  client: number
  server: number
  /** The turn of each of the replay's blocks. */
  turns: readonly number[]
  /** A battle Pokémon's size, whole, and the sources of the view's places, from the pinned
   * checkout. */
  monSize: number
  view: ViewInput
}

export const planOf = (steps: MacroStep[]): RunPlan => ({
  steps,
  startFrame: 0,
  watch: [],
  stateMarks: [],
})

export async function readRam(page: Page): Promise<Uint8Array> {
  return new Uint8Array(
    Buffer.from(await hook(page).readBytes(MAIN_RAM_START, MAIN_RAM_SIZE), 'base64'),
  )
}

/** A reader of the values in `ram`, all of main RAM. */
export function readerOf(ram: Uint8Array) {
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength)
  return (address: number, width: 1 | 2 | 4) => {
    const at = address - MAIN_RAM_START
    if (width === 1) return view.getUint8(at)
    return width === 2 ? view.getUint16(at, true) : view.getUint32(at, true)
  }
}

/** Plays `plan` to its end and gives its marks; throws by `name` when it does not end. */
export async function run(
  at: Pick<Standing, 'page' | 'label' | 'options'>,
  name: string,
  plan: RunPlan,
) {
  const known = (await hook(at.page).runReport()).marks.length
  await hook(at.page).queueRun(plan)
  const report = await follow(at.page, at.label, at.options.deadlineMs, known)
  if (report.status !== 'done') {
    logReport(report)
    throw new Error(`${name}: ${report.failed ?? 'past the deadline'}`)
  }
  return report.marks.slice(known)
}

/** The battle's one server that waits for the actions. */
function serverIn(ram: Uint8Array, numbers: Bw2Numbers): number {
  const proc = numbers.symbols.BattleServer_ProcSelectAction
  if (proc === undefined) throw new Error('bw2.json names no BattleServer_ProcSelectAction')
  const [server, ...others] = findServers(ram, MAIN_RAM_START, proc.address, numbers.battle)
  if (server === undefined || others.length > 0) throw new Error('need exactly one server')
  return server
}

/** The texts of the view's places. */
const viewInput = (source: (path: string) => string): ViewInput => ({
  cameraC: source(VIEW_SOURCES.cameraC),
  planesC: source(VIEW_SOURCES.planesC),
  fxH: source(VIEW_SOURCES.fxH),
  arm9Symbols: source(VIEW_SOURCES.arm9Symbols),
})

/** Boots the game into the replay's battle and holds the server at the first menu. */
export async function standing(
  page: Page,
  dump: string,
  options: BackgroundsOptions,
): Promise<Standing> {
  const numbers = readNumbers()
  const routine = readRoutine()
  const { replay, turns } = await momentTeam(options.team, numbers)
  if (replay === undefined) throw new Error(`the test replay ${options.team.id} gave no blocks`)
  const label = `scenery-${options.team.id}`
  const until = { label, deadlineMs: options.deadlineMs }
  const entry = await bootRun(page, dump, entryRun(replay, numbers, routine).plan, until)
  logReport(entry)
  if (entry.status !== 'done') throw new Error('the entry did not end')
  await hook(page).uncapped()
  const ram = await readRam(page)
  const read = readerOf(ram)
  const adapter = playerAdapter(numbers, (address) => read(address, 4))
  const source = listedReader(GEN5_PATHS.pokebw2)
  const pokeparamH = source('include/battle/btl_pokeparam.h')
  const at: Standing = {
    ...{ page, numbers, replay, turns, options, label, adapter, build: routine.scenery },
    client: nearClientAt(ram, numbers, replay.style),
    server: serverIn(ram, numbers),
    monSize: structLayout(pokeparamH, 'BattleMon').size,
    view: viewInput(source),
  }
  const hold: MacroStep = { kind: 'write', name: 'hold', writes: holdWrites(numbers, adapter) }
  await run(at, 'the hold', planOf([hold, wait(30)]))
  return at
}

/** Both parties' Pokémon, whole, the client's command and own step, and what a pose takes from the
 * view, of this moment. */
export async function reading(at: Standing): Promise<SceneryReading> {
  const { numbers, replay, server, client, monSize, view } = at
  const ram = await readRam(at.page)
  const read = readerOf(ram)
  const hex = (address: number, size: number) => {
    const from = address - MAIN_RAM_START
    return Buffer.from(ram.subarray(from, from + size)).toString('hex')
  }
  const party = (side: 'near' | 'far') =>
    partyMons(read, server, numbers.battle, clientOf(numbers.battle[replay.style], side)).map(
      (mon) => hex(mon.address, monSize),
    )
  const { fields } = numbers.scenery.layouts.BtlClient
  const words = CLIENT_WORDS.map((name) => {
    const field = fields[name]
    return [name, field === undefined ? '' : hex(client + field.offset, field.size)] as const
  })
  return {
    parties: { near: party('near'), far: party('far') },
    client: Object.fromEntries(words),
    view: viewReading(numbers.scenery, view, { read, hex }),
  }
}

/** Plays `blocks` of the replay on the idle client, logged under `name`. */
export async function playBlocks(at: Standing, name: string, blocks: readonly Gen5Block[]) {
  if (blocks.length === 0) throw new Error(`the replay has no blocks for ${name}`)
  await run(at, name, roundRun(at.numbers, at.adapter, { blocks }))
  log(`${name}: played ${blocks.map((block) => block.name).join(' ')}`)
}

/** Closes the menu that stands open, and leaves the client idle. */
export async function closeMenu(at: Standing): Promise<void> {
  const { numbers, adapter, client } = at
  const read = readerOf(await readRam(at.page))
  const actions = menuActions(numbers, client, (address) => read(address, 4))
  await run(at, 'the close', closeRun(numbers, adapter, actions))
}

/** The write that opens the menu of a turn at the idle client. */
export const menuStep = ({ numbers, adapter }: Standing): MacroStep => ({
  kind: 'write',
  name: 'menu-turn',
  writes: openMenu(numbers, adapter, { menu: 'turn' }),
})

/** Opens the menu of a turn at the idle client, and waits until it stands. */
export async function lastMenu(at: Standing): Promise<void> {
  await run(at, 'the last menu', planOf([menuStep(at), wait(MENU_FRAMES), mark('menu-again')]))
}

/** From the battle's first menu into the move list. Its cursor sleeps until the first press of a
 * button, which picks nothing. */
export const wakeToMoves = planOf([press('A'), wait(WAKE_FRAMES), ...pressed('moves')])

/** Picks at the last menu, whose cursor stays awake, and reads the answer; throws by name where
 * the client gives none in time. */
export async function lastPick(at: Standing): Promise<string[]> {
  const { numbers, adapter } = at
  const setup = { adapterNumbers: numbers, table: numbers, adapter }
  await run(at, 'the last pick', planOf(lastPickSteps(setup)))
  return pickProblems(readPicks(numbers, adapter, readerOf(await readRam(at.page))))
}

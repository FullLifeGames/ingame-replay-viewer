// The change of the scenery in the running Black 2 (#273), for scripts/gen5-backgrounds.ts with
// --change: one test replay's battle, entered once, walks through the backgrounds at its open menu,
// at the open move list, with the menu closed, after played blocks and at a menu opened after them.
// Around each change it reads both parties and the client's words, which must stay the same, and at
// the end the last menu must answer with a move. The move list and the B press that leads back have
// frames alone. Each
// mark's frame goes to build/gen5/frames/scenery-<replay>-<n>-<place>-<background>.png (gitignored,
// ADR 0002). Exit 1 on a change that does not end or a battle that differs after one.
import type { Page } from '@playwright/test'

import { holdWrites } from '../src/gen5/adapter.ts'
import { clientOf } from '../src/gen5/backend/slots.ts'
import type { Gen5Replay } from '../src/gen5/backend/replay.ts'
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
  changeFrames,
  changeProblems,
  changeRun,
  changeScenes,
  CLIENT_WORDS,
  lastPickSteps,
  LIST_FRAMES,
  PART_BLOCKS,
  partsOf,
  pickProblems,
  pressed,
  type SceneryReading,
} from './gen5-scenery-plan.ts'

/** Frames a menu takes to open. */
const MENU_FRAMES = 90

/** Frames after the press that wakes the first menu's cursor. */
const WAKE_FRAMES = 20

/** The battle that stands at its menu, and what a change needs of it. */
interface Standing {
  page: Page
  numbers: Bw2Numbers
  build: SceneryBuild
  replay: Gen5Replay
  options: BackgroundsOptions
  label: string
  adapter: number
  client: number
  server: number
  /** A battle Pokémon's size, whole, from the pinned checkout. */
  monSize: number
}

const planOf = (steps: MacroStep[]): RunPlan => ({
  steps,
  startFrame: 0,
  watch: [],
  stateMarks: [],
})

async function readRam(page: Page): Promise<Uint8Array> {
  return new Uint8Array(
    Buffer.from(await hook(page).readBytes(MAIN_RAM_START, MAIN_RAM_SIZE), 'base64'),
  )
}

/** A reader of the values in `ram`, all of main RAM. */
function readerOf(ram: Uint8Array) {
  const view = new DataView(ram.buffer, ram.byteOffset, ram.byteLength)
  return (address: number, width: 1 | 2 | 4) => {
    const at = address - MAIN_RAM_START
    if (width === 1) return view.getUint8(at)
    return width === 2 ? view.getUint16(at, true) : view.getUint32(at, true)
  }
}

/** Plays `plan` to its end and gives its marks; throws by `name` when it does not end. */
async function run(at: Pick<Standing, 'page' | 'label' | 'options'>, name: string, plan: RunPlan) {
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

/** Boots the game into the replay's battle and holds the server at the first menu. */
async function standing(page: Page, dump: string, options: BackgroundsOptions): Promise<Standing> {
  const numbers = readNumbers()
  const routine = readRoutine()
  const { replay } = await momentTeam(options.team, numbers)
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
  const pokeparamH = listedReader(GEN5_PATHS.pokebw2)('include/battle/btl_pokeparam.h')
  const at: Standing = {
    ...{ page, numbers, replay, options, label, adapter, build: routine.scenery },
    client: nearClientAt(ram, numbers, replay.style),
    server: serverIn(ram, numbers),
    monSize: structLayout(pokeparamH, 'BattleMon').size,
  }
  const hold: MacroStep = { kind: 'write', name: 'hold', writes: holdWrites(numbers, adapter) }
  await run(at, 'the hold', planOf([hold, wait(30)]))
  return at
}

/** Both parties' Pokémon, whole, and the client's command and own step, of this moment. */
async function reading(at: Standing): Promise<SceneryReading> {
  const { numbers, replay, server, client, monSize } = at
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
  return { parties: { near: party('near'), far: party('far') }, client: Object.fromEntries(words) }
}

/** The changes of a battle, in their order: each numbered, checked and logged. */
function changer(at: Standing) {
  let count = 0
  let failed = 0
  const change = async (place: string, background: string) => {
    count += 1
    const name = `${String(count).padStart(3, '0')}-${place}`
    const { adapter, client, options } = at
    const { style } = at.replay
    const before = await reading(at)
    const plan = changeRun(
      at.numbers,
      at.build,
      { adapter, client, style, background, disc: options.disc },
      name,
    )
    const frames = changeFrames(await run(at, `${name} to ${background}`, plan))
    const problems = changeProblems(before, await reading(at))
    if (problems.length > 0) failed += 1
    const verdict = problems.length > 0 ? problems.join('; ') : 'both parties the same'
    log(`change ${name} to ${background}: ${String(frames)} frames; ${verdict}`)
  }
  return { change, counts: () => ({ count, failed }) }
}

/** Plays a part of the replay's blocks on the idle client. */
async function playPart(at: Standing, part: number): Promise<void> {
  const blocks = at.replay.blocks.slice(part * PART_BLOCKS, (part + 1) * PART_BLOCKS)
  if (blocks.length === 0) throw new Error(`the replay has no blocks for part ${String(part + 1)}`)
  await run(at, `part ${String(part + 1)}`, roundRun(at.numbers, at.adapter, { blocks }))
  log(`part ${String(part + 1)}: played ${blocks.map(({ name }) => name).join(' ')}`)
}

/** From the battle's first menu into the move list. Its cursor sleeps until the first press of a
 * button, which picks nothing. */
const wakeToMoves = planOf([press('A'), wait(WAKE_FRAMES), ...pressed('moves')])

/** Picks at the last menu, whose cursor stays awake, and reads the answer; throws by name where
 * the client gives none in time. */
async function lastPick(at: Standing): Promise<string[]> {
  const { numbers, adapter } = at
  const setup = { adapterNumbers: numbers, table: numbers, adapter }
  await run(at, 'the last pick', planOf(lastPickSteps(setup)))
  return pickProblems(readPicks(numbers, adapter, readerOf(await readRam(at.page))))
}

/** The whole battle: every place of the change, then a pick that the last menu must take. */
export async function playChanges(page: Page, dump: string, options: BackgroundsOptions) {
  const at = await standing(page, dump, options)
  const { numbers, adapter, client, replay } = at
  const scenes = changeScenes(options.backgrounds, partsOf(replay.style))
  const { change, counts } = changer(at)
  for (const background of scenes.first) await change('menu', background)
  await run(at, 'the move list', wakeToMoves)
  await change('moves', scenes.moves)
  await run(at, 'back to the menu', planOf([press('B'), wait(LIST_FRAMES), mark('back')]))
  const read = readerOf(await readRam(page))
  const actions = menuActions(numbers, client, (address) => read(address, 4))
  await run(at, 'the close', closeRun(numbers, adapter, actions))
  await change('idle', scenes.idle)
  for (const [part, background] of scenes.after.entries()) {
    await playPart(at, part)
    await change('played', background)
  }
  const open = openMenu(numbers, adapter, { menu: 'turn' })
  const menu: MacroStep = { kind: 'write', name: 'menu-turn', writes: open }
  await run(at, 'the last menu', planOf([menu, wait(MENU_FRAMES), mark('menu-again')]))
  await change('menu', scenes.last)
  const picked = await lastPick(at)
  log(`the last pick: ${picked.join('; ') || 'a move'}`)
  const { count, failed } = counts()
  log(`changes: ${String(count - failed)} of ${String(count)} left the battle as it was`)
  return failed > 0 || picked.length > 0 ? 1 : 0
}

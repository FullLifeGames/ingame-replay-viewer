// The steps and the reads of the menu spike's run (#175): a run's state, the steps that open a
// menu and press keys, a queued run followed to its end, taps on the touch screen, and the
// player's pick read from main RAM by name. scripts/gen5-menu.ts plays the battle with them.
// Thrown away with it, or kept by #177's word.
import type { Page } from '@playwright/test'

import { holdWrites } from '../src/gen5/adapter.ts'
import { nameOfNumber } from '../src/gen5/backend/names.ts'
import { partyMons } from '../src/gen5/battle-mons.ts'
import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import type { RunReport } from '../src/gen5/hook.ts'
import { type Button, mark, type MacroStep, press, wait } from '../src/gen5/macro.ts'
import { MAIN_RAM_SIZE, MAIN_RAM_START } from '../src/gen5/main-ram.ts'
import { answerAt, openMenu, readPick } from '../src/gen5/menu.ts'
import type { ReadRam } from '../src/gen5/ram-check.ts'
import { answered, type BlockSetup, blockSteps } from '../src/gen5/replay-plan.ts'
import type * as MenuBattle from './gen5-menu-battle.ts'
import { hitAt, type Tap } from './gen5-menu-touch.ts'
import { follow, hook } from './gen5-moment-follow.ts'
import type { Battle } from './gen5-moment-read.ts'
import { type RunUntil, watchOf } from './gen5-moment-session.ts'
import { log } from './gen5-page.ts'

/** Frames from a menu's command to its first key, after a key or a tap, after an A or a tap that
 * may open the next screen, the frames a touch is held, and the frames the client may take to
 * answer the last key. */
const OPEN_FRAMES = 180
const KEY_FRAMES = 30
const SCREEN_FRAMES = 150
const TOUCH_FRAMES = 10
const ANSWER_FRAMES = 600
/** Frames between two frames of a menu while it opens or closes, and of a block. */
const MENU_EVERY = 60
const BLOCK_EVERY = 120

/** What the whole run plays with. */
export interface Run {
  page: Page
  numbers: Bw2Numbers
  battle: Battle
  setup: BlockSetup
  until: RunUntil
  /** The marks of the session's earlier runs, which the page's report keeps. */
  known: number
  /** The choices from the first on that the run makes by touch. */
  touch: number
  /** The client's actions, where the last answer of some size pointed. */
  actions?: number | undefined
}

export type Update = MenuBattle.Update

/** Each key alone, then the frames its screen may take and a frame of it. */
export const keySteps = (name: string, keys: readonly Button[]): MacroStep[] =>
  keys.flatMap((key, i) => [
    press(key),
    wait(key === 'A' && i < keys.length - 1 ? SCREEN_FRAMES : KEY_FRAMES),
    mark(`${name}-key${String(i + 1)}-${key}`),
  ])

/** The wait for the client's answer, after the last key, tap or close. */
export const answerStep = (setup: BlockSetup, name: string): MacroStep => ({
  kind: 'until',
  name,
  checks: [answered(setup)],
  holdFor: 1,
  limit: ANSWER_FRAMES,
  markEvery: MENU_EVERY,
})

/** The frames of a menu as it opens. */
export const openingSteps = (name: string): MacroStep[] =>
  Array.from({ length: OPEN_FRAMES / MENU_EVERY }, (_, i) => [
    wait(MENU_EVERY),
    mark(`${name}-open${String(i + 1)}`),
  ]).flat()

/** The steps that open the update's menu: the hold for the game's own first menu, else the front's
 * PP and the menu's command. */
export function openSteps({ numbers, setup }: Run, at: number, { menu, pp }: Update): MacroStep[] {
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
export async function played(run: Run, steps: MacroStep[]): Promise<RunReport> {
  const { page, numbers, battle, until } = run
  const plan = { steps, startFrame: 0, watch: watchOf(numbers, battle), stateMarks: [] }
  await hook(page).queueRun(plan)
  const report = await follow(page, until.label, until.deadlineMs, run.known)
  run.known = report.marks.length
  if (report.status !== 'done') log(`run ${report.status}: ${report.failed ?? 'no reason'}`)
  return report
}

/** Whether `steps` played to their end. */
export const playedWhole = async (run: Run, steps: MacroStep[]) =>
  (await played(run, steps)).status === 'done'

/** Each button touched alone, held while the emulator plays TOUCH_FRAMES, then the frames its
 * screen may take; false when a run failed. */
export async function tapped(run: Run, name: string, taps: readonly Tap[]): Promise<boolean> {
  for (const [i, tap] of taps.entries()) {
    log(`${name} tap ${tap.name}: ${await hitAt(run.page, tap)}`)
    await run.page.mouse.down()
    const held = await playedWhole(run, [wait(TOUCH_FRAMES), mark(`${name}-tap${String(i + 1)}`)])
    await run.page.mouse.up()
    const settle = wait(i < taps.length - 1 ? SCREEN_FRAMES : KEY_FRAMES)
    if (
      !held ||
      !(await playedWhole(run, [settle, mark(`${name}-tap${String(i + 1)}-${tap.name}`)]))
    )
      return false
  }
  return true
}

/** The steps of the blocks an update leads to, with a frame every BLOCK_EVERY while one waits. */
export const blocksSteps = (
  run: Run,
  blocks: readonly Parameters<typeof blockSteps>[1][],
): MacroStep[] =>
  blocks.flatMap((block) =>
    blockSteps({ ...run.setup, markEvery: BLOCK_EVERY }, block, run.numbers.textBox),
  )

/** A reader over a copy of main RAM. */
export async function ramOf(page: Page): Promise<{ ram: Uint8Array; read: ReadRam }> {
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

/** The player's pick by name, as the table gives it (`move Surf`, `switch Flygon`); keeps where
 * an answer of some size pointed. */
export async function pickName(run: Run): Promise<string> {
  const { page, numbers, battle } = run
  const { read } = await ramOf(page)
  run.actions = answerAt(numbers, battle.adapter, read) ?? run.actions
  const pick = readPick(numbers, battle.adapter, read)
  if (pick.kind === 'none') return 'no pick'
  if (pick.kind === 'other') return `other ${pick.action ?? 'action'}`
  if (pick.kind === 'move') return `move ${nameOfNumber('move', pick.move) ?? '?'}`
  const mons = partyMons(read, battle.server, numbers.battle, battle.parties.near.client)
  return `switch ${nameOfNumber('species', mons[pick.slot]?.species ?? 0) ?? '?'}`
}

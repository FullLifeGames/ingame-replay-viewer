// The menu spike (#175): a hand-made battle of seven turns (gen5-menu-battle.ts) in which the player
// picks in Black 2's own menus. From the first action menu on the server stays held, and each
// choice is one round: the menu opens by its adapter command, keys or taps pick, the script reads
// the pick from main RAM and compares it by name with the table, and the blocks it leads to play.
// A refused pick prints its reason and the same menu opens again; a closed menu gets a cmdLimitTime
// not 0, the game answers, and the next menu opens after it. A menu that no pick answered gets the
// keys once more after three presses of B. It writes frames of each menu under build/gen5/frames/
// (gitignored, ADR 0002). Exit 1 on a pick that differs, a failed run or a request the page must
// not make. Thrown away, or kept by #177's word.
// Usage: GEN5_DUMP=<path> node scripts/gen5-menu.ts [--until <choices>] [--touch <choices>]
// [--touch-mode Mouse|Touch] [--label menu] [--minutes 60].
import { join } from 'node:path'
import { parseArgs } from 'node:util'

import type { Page } from '@playwright/test'
import { runnerImport } from 'vite'

import { type Button, mark, type MacroStep, wait } from '../src/gen5/macro.ts'
import { closeMenu, openMenu, reopenable } from '../src/gen5/menu.ts'
import { entryRun } from '../src/gen5/replay-run.ts'
import type * as MenuBattle from './gen5-menu-battle.ts'
import {
  answerStep,
  blocksSteps,
  keySteps,
  openingSteps,
  openSteps,
  pickName,
  playedWhole,
  ramOf,
  type Run,
  tapped,
  type Update,
} from './gen5-menu-steps.ts'
import { hitAt, POKEMON_MIDDLE, TOUCH_MODES, withTouchMode } from './gen5-menu-touch.ts'
import { hook, logReport } from './gen5-moment-follow.ts'
import { readBattle } from './gen5-moment-read.ts'
import {
  bootRun,
  readNumbers,
  readRoutine,
  type RunUntil,
  withGen5Page,
} from './gen5-moment-session.ts'
import { log, sampleLine } from './gen5-page.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** How a menu got its answer: by the first input, by keys after three B, or not at all. */
type Answer = 'first' | 'again' | undefined

/** The frames between the third B and the keys. */
const BACK_FRAMES = 150

/** Three B back to a menu's first screen, then `keys` and the answer. */
const againSteps = (run: Run, name: string, keys: readonly Button[]): MacroStep[] => [
  ...keySteps(`${name}-again-back`, ['B', 'B', 'B']),
  wait(BACK_FRAMES),
  ...keySteps(`${name}-again`, keys),
  answerStep(run.setup, `${name}-again-picked`),
]

interface Input {
  keys: readonly Button[]
  taps?: Update['taps'] | undefined
}

/** Plays `open` and its frames, then the taps or the keys and the answer; once more by keys. */
async function picked(run: Run, name: string, open: MacroStep[], input: Input): Promise<Answer> {
  const answer = answerStep(run.setup, `${name}-picked`)
  const opened = [...open, ...openingSteps(name)]
  const first =
    input.taps === undefined
      ? await playedWhole(run, [...opened, ...keySteps(name, input.keys), answer])
      : (await playedWhole(run, opened)) &&
        (await tapped(run, name, input.taps)) &&
        (await playedWhole(run, [answer]))
  if (first) return 'first'
  return (await playedWhole(run, againSteps(run, name, input.keys))) ? 'again' : undefined
}

/** The refused pick: its menu and keys, its read-back and the blocks that print why. */
async function refusedFirst(run: Run, name: string, open: MacroStep[], update: Update) {
  const { refused } = update
  if (refused === undefined) return true
  if ((await picked(run, `${name}-refused`, open, { keys: refused.keys })) === undefined)
    return false
  const read = await pickName(run)
  const right = read === refused.pick
  log(`${name}: read ${read}, ${right ? 'refused as planned' : `expected ${refused.pick}`}`)
  const print = blocksSteps(run, refused.blocks)
  return right && (await playedWhole(run, [...print, mark(`${name}-refused`)]))
}

/** The same menu once more after a refused pick, with no PP block. */
function reopenSteps(run: Run, { menu }: Update): MacroStep[] {
  const writes = openMenu(run.numbers, run.setup.adapter, menu)
  return [{ kind: 'write', name: `menu-${menu}-again`, writes }]
}

/** A touch that the keys had to finish: the choice counts as missed. */
const RESCUED = 'keys after touch failed'

/** The input that gave the answer. */
const inputName = (tapped: boolean, how: Answer) =>
  !tapped ? 'keys' : how === 'first' ? 'touch' : RESCUED

/** One choice: its menu, its pick against the table and its blocks; undefined when a run failed. */
async function choice(run: Run, at: number, update: Update): Promise<boolean | undefined> {
  const name = `c${String(at + 1)}`
  const head = `choice ${String(at + 1)} (${update.menu})`
  if (update.closed === true) return closed(run, at, update)
  const first = openSteps(run, at, update)
  if (!(await refusedFirst(run, name, first, update))) return undefined
  const open = update.refused === undefined ? first : reopenSteps(run, update)
  const taps = at < run.touch ? update.taps : undefined
  const how = await picked(run, name, open, { keys: update.keys, taps })
  if (how === undefined) {
    log(`${head}: no pick; expected ${update.pick}`)
    return undefined
  }
  const read = await pickName(run)
  const by = inputName(taps !== undefined, how)
  const right = read === update.pick && by !== RESCUED
  log(`${head}: read ${read} by ${by}, ${right ? 'as picked' : `expected ${update.pick}`}`)
  const played = await playedWhole(run, [
    ...blocksSteps(run, update.blocks),
    mark(`${name}-played`),
  ])
  return played ? right : undefined
}

/** A menu closed from outside by cmdLimitTime at the kept actions; by keys when the close fails.
 * The game's own answer stays unread, and cmdLimitTime goes back to 0 before the blocks. */
async function closed(run: Run, at: number, update: Update): Promise<boolean | undefined> {
  const name = `c${String(at + 1)}`
  const { actions, numbers } = run
  if (actions === undefined) throw new Error(`${name}: no answer kept to find cmdLimitTime by`)
  const close: MacroStep = {
    kind: 'write',
    name: `${name}-close`,
    writes: closeMenu(numbers, actions),
  }
  const steps = [...openSteps(run, at, update), ...openingSteps(name), close]
  const shut = await playedWhole(run, [...steps, answerStep(run.setup, `${name}-closed`)])
  if (!shut && !(await playedWhole(run, againSteps(run, name, update.keys)))) return undefined
  const read = await pickName(run)
  const how = shut ? 'closed from outside' : 'closed by keys'
  log(`choice ${String(at + 1)}: ${how}; the game answered ${read}, left unread`)
  const reopen: MacroStep = {
    kind: 'write',
    name: `${name}-reopen`,
    writes: reopenable(numbers, actions),
  }
  const blocks = [reopen, mark(`${name}-after-close`), ...blocksSteps(run, update.blocks)]
  return (await playedWhole(run, [...blocks, mark(`${name}-played`)])) ? shut : undefined
}

interface Options {
  choices: number
  touch: number
}

async function play(page: Page, dump: string, until: RunUntil, options: Options): Promise<number> {
  const numbers = readNumbers()
  const path = join(GEN5_PATHS.repo, 'scripts', 'gen5-menu-battle.ts')
  const runner = { configFile: false, logLevel: 'silent' } as const
  const { module } = await runnerImport<typeof MenuBattle>(path, runner)
  const { replay, updates } = module.menuBattle(numbers)
  const first = await bootRun(page, dump, entryRun(replay, numbers, readRoutine()).plan, until)
  logReport(first)
  if (first.status !== 'done') return 1
  await hook(page).uncapped()
  const battle = readBattle((await ramOf(page)).ram, numbers, replay.parties)
  const setup = { adapterNumbers: numbers, table: numbers, adapter: battle.adapter }
  const known = first.marks.length
  const run: Run = { page, numbers, battle, setup, until, known, touch: options.touch }
  if (options.touch > 0) log(`at ${POKEMON_MIDDLE.name}: ${await hitAt(page, POKEMON_MIDDLE)}`)
  let right = 0
  for (const [at, update] of updates.slice(0, options.choices).entries()) {
    const result = await choice(run, at, update)
    if (result === undefined) break
    if (result) right += 1
  }
  log(`${String(right)} of ${String(options.choices)} choices read back as picked`)
  return right === options.choices ? 0 : 1
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      until: { type: 'string', default: '9' },
      touch: { type: 'string', default: '0' },
      'touch-mode': { type: 'string' },
      label: { type: 'string', default: 'menu' },
      minutes: { type: 'string', default: '60' },
    },
  })
  const dump = process.env.GEN5_DUMP
  if (!dump) throw new Error('set GEN5_DUMP to the path of the Black 2 (USA) dump')
  const mode = TOUCH_MODES.find((one) => one === values['touch-mode'])
  if (values['touch-mode'] !== undefined && mode === undefined) {
    throw new Error(`--touch-mode takes ${TOUCH_MODES.join(' or ')}`)
  }
  log(`gen5-menu: ${JSON.stringify(values)}; ${sampleLine()}`)
  const until = { label: values.label, deadlineMs: Date.now() + Number(values.minutes) * 60_000 }
  const options = { choices: Number(values.until), touch: Number(values.touch) }
  await withGen5Page('', async (page) => {
    if (mode !== undefined) await withTouchMode(page, mode)
    return play(page, dump, until, options)
  })
}

if (import.meta.main) await main()

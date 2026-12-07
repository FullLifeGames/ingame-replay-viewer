// The invented fixtures of the Gen 5 specs (#97) against pokebw2's real numbers in
// build/gen5/bw2.json, which scripts/gen5-bw2.ts generates from the pinned checkout. A fixture
// carries pokebw2's names with numbers made up for the specs: no field may sit at the generated
// place and no other number may equal the generated one under the same name, else the tracked
// fixture would hold pokebw2's layout. The rules live in scripts/gen5-numbers-compare.ts, which
// the typed-literal check shares; a value from 0 to 3 counts like a large one, and that header
// says why. CI fetches the pin and generates the file before the check, so there a missing file
// fails the guard; on a machine without it the spec skips. CI's log is public, so a failure lists
// names alone.
import { existsSync, readdirSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import type { Bw2Numbers } from '../src/gen5/bw2-numbers.ts'
import { ADAPTER_LAYOUT, ADAPTER_NUMBERS } from '../src/gen5/adapter.fixtures.ts'
import { CHECK_NUMBERS } from '../src/gen5/battle-check.fixtures.ts'
import { BATTLE, ONE_CLIENT_TWICE, SWAPPED_SINGLE } from '../src/gen5/battle-mons.fixtures.ts'
import { REPLAY_EFFECTS } from '../src/gen5/backend/replay-effects.fixtures.ts'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { ENTRY } from '../src/gen5/direct-entry.fixtures.ts'
import { GAUGE, ODD_GAUGE } from '../src/gen5/hp-numbers.fixtures.ts'
import { STAGE } from '../src/gen5/disc.fixtures.ts'
import { MENU_NUMBERS } from '../src/gen5/menu.fixtures.ts'
import { PKM, TEAM_PKM, TERMINATOR } from '../src/gen5/pkm.fixtures.ts'
import { PLACES, TRAINER } from '../src/gen5/route.fixtures.ts'
import { backgroundNumbers } from './gen5-bw2-backgrounds.ts'
import { BACKGROUND_INPUT } from './gen5-bw2-backgrounds.fixtures.ts'
import { battleNumbers } from './gen5-bw2-battle.ts'
import { effectNumbers } from './gen5-bw2-effects.ts'
import { EFFECTS_CONSTANTS, EFFECTS_INPUT, EFFECTS_ITEMS } from './gen5-bw2-effects.fixtures.ts'
import { FLOW_SOURCES, flowNumbers } from './gen5-bw2-flow.ts'
import { LINE_TABLES, putIds } from './gen5-bw2-lines.ts'
import { PARTY_NUMBERS } from './gen5-moment-party.fixtures.ts'
import { INVENTED, SWAPPED } from './gen5-moment-scene.fixtures.ts'
import { ROOMY_NUMBERS } from './gen5-moment-room.fixtures.ts'
import { FLOW_INPUT } from './gen5-bw2-flow.fixtures.ts'
import { HANDLER_INPUT } from './gen5-bw2-handlers.fixtures.ts'
import { stickyHoldMoves, typedInBattle } from './gen5-bw2-handler-moves.ts'
import { HANDLER_MOVES_INPUT } from './gen5-bw2-handler-moves.fixtures.ts'
import { moveConditions } from './gen5-bw2-move-conditions.ts'
import { MOVE_CONDITIONS_INPUT } from './gen5-bw2-move-conditions.fixtures.ts'
import { BATTLE_SOURCES } from './gen5-bw2-battle.fixtures.ts'
import { entryNumbers } from './gen5-bw2-entry.ts'
import { ENTRY_INPUT } from './gen5-bw2-entry.fixtures.ts'
import { fontNumbers } from './gen5-bw2-font.ts'
import { FONT_INPUT } from './gen5-bw2-font.fixtures.ts'
import { formNumbers } from './gen5-bw2-forms.ts'
import { FORM_INPUT, FORM_ORDER } from './gen5-bw2-forms.fixtures.ts'
import { actionNumbers } from './gen5-bw2-action.ts'
import { ACTION_INPUT } from './gen5-bw2-action.fixtures.ts'
import { gaugeNumbers } from './gen5-bw2-gauge.ts'
import { GAUGE_INPUT, ODD_READ_GAUGE } from './gen5-bw2-gauge.fixtures.ts'
import { stageNumbers } from './gen5-bw2-stage.ts'
import { STAGE_INPUT } from './gen5-bw2-stage.fixtures.ts'
import { pkmNumbers } from './gen5-bw2-pkm.ts'
import { PKM_INPUT } from './gen5-bw2-pkm.fixtures.ts'
import { REPORT_NUMBERS, REPORT_OUTSIDE } from './gen5-bw2-report.fixtures.ts'
import { at, namesAt } from './gen5-numbers-compare.ts'
import { GEN5_PATHS } from './gen5-paths.ts'
import { switchNumbers } from './gen5-bw2-switch.ts'
import { textNumbers } from './gen5-bw2-text.ts'
import { TEXT_INPUT } from './gen5-bw2-text.fixtures.ts'
import { textBoxNumbers } from './gen5-bw2-textbox.ts'
import { TEXT_BOX_INPUT, TEXT_BOX_NUMBERS } from './gen5-bw2-textbox.fixtures.ts'

const FILE = GEN5_PATHS.bw2Json

/** The folders whose `*.fixtures.ts` modules the guard walks. */
const FOLDERS = ['src/gen5/', 'src/gen5/backend/', 'scripts/']

/** The backend's lines whose C lives in a handler file (gen5-bw2-handlers.fixtures.ts). */
const HANDLER_LINES = Object.values(LINE_TABLES)
  .flatMap((lines) => Object.values(lines))
  .filter(({ source }) => source.file !== FLOW_SOURCES.flowC)

/** The handler files' C, by what the line check reads from it: the k-th message ID each handler
 * line's function puts, by bank and label, so that every ID meets the generated one of its label. */
function handlerIds(k: number) {
  const ids: Record<string, Record<string, number>> = { standard: {}, set: {} }
  for (const { bank, label, source } of HANDLER_LINES) {
    const id = putIds(FLOW_INPUT, source)[k]
    if (id !== undefined) (ids[bank] ??= {})[label] = id
  }
  return ids
}
const HANDLER_PUTS = Math.max(
  ...HANDLER_LINES.map(({ source }) => putIds(FLOW_INPUT, source).length),
)

/** The rows of one fixture module: each export by name, with the value compared and its place. */
const rowsOf = (module: string, rows: Readonly<Record<string, readonly [unknown, string[]]>>) =>
  Object.entries(rows).map(([name, [value, path]]) => ({ module, name, value, path }))

/** Each fixture under pokebw2's names: its module, its export, and where the generated file keeps
 * the numbers of the same names. A fixture of C texts is compared by what its reader computes
 * from them. */
const COMPARED = [
  { module: 'src/gen5/pkm.fixtures.ts', name: 'PKM', value: PKM, path: ['pkm'] },
  { module: 'src/gen5/pkm.fixtures.ts', name: 'TEAM_PKM', value: TEAM_PKM, path: ['pkm'] },
  {
    module: 'src/gen5/pkm.fixtures.ts',
    name: 'TERMINATOR',
    value: TERMINATOR,
    path: ['entry', 'constants', 'CHAR_EOM'],
  },
  { module: 'src/gen5/direct-entry.fixtures.ts', name: 'ENTRY', value: ENTRY, path: ['entry'] },
  { module: 'src/gen5/battle-mons.fixtures.ts', name: 'BATTLE', value: BATTLE, path: ['battle'] },
  ...rowsOf('src/gen5/battle-mons.fixtures.ts', {
    SWAPPED_SINGLE: [SWAPPED_SINGLE, ['battle', 'single']],
    ONE_CLIENT_TWICE: [ONE_CLIENT_TWICE, ['battle', 'single']],
  }),
  ...(
    [
      ['INVENTED', INVENTED],
      ['SWAPPED', SWAPPED],
    ] as const
  ).map(([name, value]) => ({
    module: 'scripts/gen5-moment-scene.fixtures.ts',
    name,
    value,
    path: ['battle', 'single'],
  })),
  {
    module: 'src/gen5/battle-check.fixtures.ts',
    name: 'CHECK_NUMBERS',
    value: CHECK_NUMBERS,
    path: [],
  },
  { module: 'src/gen5/route.fixtures.ts', name: 'PLACES', value: PLACES, path: ['route'] },
  {
    module: 'src/gen5/route.fixtures.ts',
    name: 'TRAINER',
    value: TRAINER,
    path: ['saveTrainer'],
  },
  ...rowsOf('src/gen5/hp-numbers.fixtures.ts', {
    GAUGE: [GAUGE, ['gauge']],
    ODD_GAUGE: [ODD_GAUGE, ['gauge']],
  }),
  ...rowsOf('src/gen5/disc.fixtures.ts', { STAGE: [STAGE, ['stage']] }),
  ...rowsOf('src/gen5/adapter.fixtures.ts', {
    ADAPTER_LAYOUT: [ADAPTER_LAYOUT, ['adapter']],
    ADAPTER_NUMBERS: [ADAPTER_NUMBERS, []],
  }),
  {
    module: 'scripts/gen5-bw2-entry.fixtures.ts',
    name: 'ENTRY_INPUT',
    value: entryNumbers(ENTRY_INPUT),
    path: ['entry'],
  },
  ...rowsOf('scripts/gen5-bw2-backgrounds.fixtures.ts', {
    BACKGROUND_INPUT: [backgroundNumbers(BACKGROUND_INPUT), ['entry', 'backgrounds']],
  }),
  {
    module: 'scripts/gen5-bw2-pkm.fixtures.ts',
    name: 'PKM_INPUT',
    value: pkmNumbers(PKM_INPUT),
    path: ['pkm'],
  },
  {
    module: 'scripts/gen5-bw2-battle.fixtures.ts',
    name: 'BATTLE_SOURCES',
    value: battleNumbers(BATTLE_SOURCES),
    path: ['battle'],
  },
  {
    module: 'scripts/gen5-bw2-font.fixtures.ts',
    name: 'FONT_INPUT',
    value: fontNumbers(FONT_INPUT),
    path: ['font'],
  },
  {
    module: 'scripts/gen5-bw2-text.fixtures.ts',
    name: 'TEXT_INPUT',
    value: textNumbers(TEXT_INPUT),
    path: ['text'],
  },
  {
    module: 'scripts/gen5-bw2-textbox.fixtures.ts',
    name: 'TEXT_BOX_INPUT',
    value: textBoxNumbers(TEXT_BOX_INPUT),
    path: ['textBox'],
  },
  {
    module: 'scripts/gen5-bw2-textbox.fixtures.ts',
    name: 'TEXT_BOX_NUMBERS',
    value: TEXT_BOX_NUMBERS,
    path: ['textBox'],
  },
  ...(
    [
      ['REPORT_NUMBERS', REPORT_NUMBERS],
      ['REPORT_OUTSIDE', REPORT_OUTSIDE],
    ] as const
  ).map(([name, value]) => ({
    module: 'scripts/gen5-bw2-report.fixtures.ts',
    name,
    value,
    path: [],
  })),
  ...rowsOf('scripts/gen5-bw2-gauge.fixtures.ts', {
    GAUGE_INPUT: [gaugeNumbers(GAUGE_INPUT), ['gauge']],
    ODD_READ_GAUGE: [ODD_READ_GAUGE, ['gauge']],
  }),
  ...rowsOf('scripts/gen5-bw2-stage.fixtures.ts', {
    STAGE_INPUT: [stageNumbers(STAGE_INPUT), ['stage']],
  }),
  {
    module: 'scripts/gen5-bw2-flow.fixtures.ts',
    name: 'FLOW_INPUT',
    value: flowNumbers(FLOW_INPUT),
    path: ['flow'],
  },
  {
    module: 'scripts/gen5-bw2-handlers.fixtures.ts',
    name: 'HANDLER_INPUT.movesC',
    value: switchNumbers({ ...HANDLER_INPUT, posH: EFFECTS_INPUT.posH }),
    path: ['flow'],
  },
  ...Array.from({ length: HANDLER_PUTS }, (_, k) => ({
    module: 'scripts/gen5-bw2-handlers.fixtures.ts',
    name: `HANDLER_INPUT[${String(k)}]`,
    value: handlerIds(k),
    path: ['text'],
  })),
  {
    module: 'scripts/gen5-bw2-handler-moves.fixtures.ts',
    name: 'HANDLER_MOVES_INPUT',
    value: {
      typedInBattle: typedInBattle(HANDLER_MOVES_INPUT.movesC),
      stickyHoldMoves: stickyHoldMoves(HANDLER_MOVES_INPUT.abilitiesC),
    },
    path: ['effects'],
  },
  ...rowsOf('scripts/gen5-bw2-move-conditions.fixtures.ts', {
    MOVE_CONDITIONS_INPUT: [moveConditions(MOVE_CONDITIONS_INPUT), ['effects', 'moveConditions']],
  }),
  ...rowsOf('scripts/gen5-bw2-action.fixtures.ts', {
    ACTION_INPUT: [actionNumbers(ACTION_INPUT), ['action']],
  }),
  ...rowsOf('src/gen5/menu.fixtures.ts', { MENU_NUMBERS: [MENU_NUMBERS, []] }),
  {
    module: 'src/gen5/backend/replay-effects.fixtures.ts',
    name: 'REPLAY_EFFECTS',
    value: REPLAY_EFFECTS,
    path: ['effects'],
  },
  ...rowsOf('scripts/gen5-bw2-effects.fixtures.ts', {
    EFFECTS_INPUT: [effectNumbers(EFFECTS_INPUT, EFFECTS_CONSTANTS), ['effects']],
    EFFECTS_CONSTANTS: [EFFECTS_CONSTANTS, ['battle', 'constants']],
    EFFECTS_ITEMS: [EFFECTS_ITEMS, ['pkm', 'items']],
  }),
  {
    module: 'scripts/gen5-bw2-forms.fixtures.ts',
    name: 'FORM_INPUT',
    value: formNumbers(FORM_INPUT, FORM_ORDER),
    path: ['forms'],
  },
  {
    module: 'scripts/gen5-moment-party.fixtures.ts',
    name: 'PARTY_NUMBERS',
    value: PARTY_NUMBERS.battle,
    path: ['battle'],
  },
  ...(['queueSize', 'adapter'] as const).map((key) => ({
    module: 'scripts/gen5-moment-room.fixtures.ts',
    name: `ROOMY_NUMBERS.${key}`,
    value: ROOMY_NUMBERS[key],
    path: [key],
  })),
  ...(
    [
      'text',
      'flow',
      'effects',
      'serverCommands',
      'messages',
      'queueSize',
      'battle',
      'textBox',
      'gauge',
      'forms',
    ] as const
  ).map((key) => ({
    module: `src/gen5/backend/replay${key === 'text' ? '-text' : ''}.fixtures.ts`,
    name: `REPLAY_NUMBERS.${key}`,
    value: REPLAY_NUMBERS[key],
    path: [key],
  })),
]

/** The fixture modules that hold no number of pokebw2: the hand lists' C of names alone and the
 * archives' fixtures. `ROUTINE` beside `ENTRY` stays out of the compare too: it is the build of our
 * own routine, not pokebw2's. */
const NOT_POKEBW2 = [
  'scripts/gen5-hand-lists.fixtures.ts',
  'src/gen5/lzma.fixtures.ts',
  'src/gen5/seven-zip.fixtures.ts',
]

// Scene: CI must never pass with the spec on the real numbers skipped.
it.runIf(Boolean(process.env.CI))('finds build/gen5/bw2.json under CI', () => {
  expect(existsSync(FILE), 'build/gen5/bw2.json exists').toBe(true)
})

describe('the fixtures under the guard', () => {
  // Scene: a new fixture module with pokebw2's names must not slip past the compare below.
  it('compares every fixture module of its folders or names it as no pokebw2 fixture', () => {
    const modules = FOLDERS.flatMap((folder) =>
      readdirSync(new URL(`../${folder}`, import.meta.url))
        .filter((file) => file.endsWith('.fixtures.ts'))
        .map((file) => `${folder}${file}`),
    )
    const known = new Set([...COMPARED.map(({ module }) => module), ...NOT_POKEBW2])
    expect(modules.filter((module) => !known.has(module))).toEqual([])
  })
})

describe.skipIf(!existsSync(FILE))('the invented fixtures on the real numbers', () => {
  let cached: Bw2Numbers | undefined
  const real = (): Bw2Numbers => (cached ??= JSON.parse(readFileSync(FILE, 'utf8')) as Bw2Numbers)

  it('finds each fixture its place in the generated file', () => {
    const missing = COMPARED.filter(({ path }) => at(real(), path) === undefined)
    expect(missing.map(({ name }) => name)).toEqual([])
  })

  for (const { module, name, value, path } of COMPARED) {
    // Scene: a fixture whose members sit in the real order with natural types gets the real
    // offsets for free; the guard names each such number so that it moves.
    it(`${module}: no number of ${name} equals the generated one`, () => {
      expect(namesAt(value, real(), path, name)).toEqual([])
    })
  }
})

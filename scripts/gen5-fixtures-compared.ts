// The fixture modules that scripts/gen5-fixtures-real.test.ts compares with pokebw2's real
// numbers (#97): each export under pokebw2's names, with the value compared and the place in
// build/gen5/bw2.json that holds the numbers of the same names. A fixture of C texts is compared by
// what its reader computes from it. Moved out of the spec to keep it under the file ceiling (#162,
// #167).
import { ADAPTER_LAYOUT, ADAPTER_NUMBERS } from '../src/gen5/adapter.fixtures.ts'
import { CHECK_NUMBERS } from '../src/gen5/battle-check.fixtures.ts'
import { BATTLE, ONE_CLIENT_TWICE, SWAPPED_SINGLE } from '../src/gen5/battle-mons.fixtures.ts'
import type { Gen5Line } from '../src/gen5/backend/lines.ts'
import { REPLAY_EFFECTS } from '../src/gen5/backend/replay-effects.fixtures.ts'
import { REPLAY_TEXT } from '../src/gen5/backend/replay-text.fixtures.ts'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { ENTRY } from '../src/gen5/direct-entry.fixtures.ts'
import { GAUGE, ODD_GAUGE } from '../src/gen5/hp-numbers.fixtures.ts'
import { STAGE } from '../src/gen5/disc.fixtures.ts'
import { SKIP } from '../src/gen5/jump.fixtures.ts'
import { SCENERY } from '../src/gen5/scenery.fixtures.ts'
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
import { CHARGE_HANDLERS_C } from './gen5-bw2-charge-handlers.fixtures.ts'
import { HANDLER_INPUT } from './gen5-bw2-handlers.fixtures.ts'
import { handlerMoves } from './gen5-bw2-handler-moves.ts'
import { HANDLER_MOVES_INPUT } from './gen5-bw2-handler-moves.fixtures.ts'
import { moveConditions } from './gen5-bw2-move-conditions.ts'
import { MOVE_CONDITIONS_INPUT } from './gen5-bw2-move-conditions.fixtures.ts'
import { fieldEffects } from './gen5-bw2-field-effects.ts'
import { turnCheck } from './gen5-bw2-turn-check.ts'
import { FIELD_EFFECT_INPUT } from './gen5-bw2-field-effects.fixtures.ts'
import { TURN_CHECK_INPUT } from './gen5-bw2-turn-check.fixtures.ts'
import { BATTLE_SOURCES } from './gen5-bw2-battle.fixtures.ts'
import { setupClients, setupIndices, SETUPS } from './gen5-bw2-clients.ts'
import { CLIENT_H, MAIN_C, SETUP_C } from './gen5-bw2-clients.fixtures.ts'
import { entryNumbers } from './gen5-bw2-entry.ts'
import { ENTRY_INPUT } from './gen5-bw2-entry.fixtures.ts'
import { fontNumbers } from './gen5-bw2-font.ts'
import { FONT_INPUT } from './gen5-bw2-font.fixtures.ts'
import { formNumbers } from './gen5-bw2-forms.ts'
import { FORM_INPUT, FORM_ORDER } from './gen5-bw2-forms.fixtures.ts'
import { growthNumbers } from './gen5-bw2-growth.ts'
import { GROWTH_INPUT, GROWTH_SPECIES } from './gen5-bw2-growth.fixtures.ts'
import { actionNumbers } from './gen5-bw2-action.ts'
import { ACTION_INPUT } from './gen5-bw2-action.fixtures.ts'
import { gaugeNumbers } from './gen5-bw2-gauge.ts'
import { GAUGE_INPUT, ODD_READ_GAUGE } from './gen5-bw2-gauge.fixtures.ts'
import { stageNumbers } from './gen5-bw2-stage.ts'
import { STAGE_INPUT } from './gen5-bw2-stage.fixtures.ts'
import { sceneryNumbers } from './gen5-bw2-scenery.ts'
import { SCENERY_INPUT } from './gen5-bw2-scenery.fixtures.ts'
import { skipNumbers } from './gen5-bw2-skip.ts'
import { SKIP_INPUT } from './gen5-bw2-skip.fixtures.ts'
import { pkmNumbers } from './gen5-bw2-pkm.ts'
import { PKM_INPUT } from './gen5-bw2-pkm.fixtures.ts'
import { REPORT_NUMBERS, REPORT_OUTSIDE } from './gen5-bw2-report.fixtures.ts'
import { switchNumbers } from './gen5-bw2-switch.ts'
import { textNumbers } from './gen5-bw2-text.ts'
import { TEXT_INPUT } from './gen5-bw2-text.fixtures.ts'
import { textBoxNumbers } from './gen5-bw2-textbox.ts'
import { TEXT_BOX_INPUT, TEXT_BOX_NUMBERS } from './gen5-bw2-textbox.fixtures.ts'

/** The backend's lines whose C lives in a handler file (gen5-bw2-handlers.fixtures.ts). */
const HANDLER_LINES = Object.values(LINE_TABLES)
  .flatMap((lines) => Object.values(lines))
  .filter(({ source }) => source.file !== FLOW_SOURCES.flowC)

/** The modules whose C stands for a handler file of its own, by that file; the C of every other
 * handler file lives in HANDLER_INPUT. */
const OWN_HANDLERS = new Map([
  [FLOW_SOURCES.itemsC, 'gen5-bw2-item-handlers'],
  [FLOW_SOURCES.conditionsC, 'gen5-bw2-condition-effects'],
])
const CHARGE_HANDLERS = 'gen5-bw2-charge-handlers'
const HANDLER_MODULES = ['gen5-bw2-handlers', CHARGE_HANDLERS, ...OWN_HANDLERS.values()]

/** The module whose C holds the function of `source`: a two-turn move's handlers stand in one of
 * their own (#225), which HANDLER_INPUT joins to its move handlers. */
const moduleOf = ({ file, function: fn }: Gen5Line['source']) =>
  OWN_HANDLERS.get(file) ??
  (CHARGE_HANDLERS_C.includes(` ${fn}(`) ? CHARGE_HANDLERS : 'gen5-bw2-handlers')

/** The handler files' C in `module`, by what the line check reads from it: the k-th message ID
 * each handler line's function puts, by bank and label, so that every ID meets the generated one
 * of its label. */
function handlerIds(k: number, module: string) {
  const ids: Record<string, Record<string, number>> = { standard: {}, set: {} }
  for (const { bank, label, source } of HANDLER_LINES) {
    if (moduleOf(source) !== module) continue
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
export const COMPARED = [
  ...rowsOf('src/gen5/pkm.fixtures.ts', {
    PKM: [PKM, ['pkm']],
    TEAM_PKM: [TEAM_PKM, ['pkm']],
    TERMINATOR: [TERMINATOR, ['entry', 'constants', 'CHAR_EOM']],
  }),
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
  ...rowsOf('src/gen5/jump.fixtures.ts', { SKIP: [SKIP, ['skip']] }),
  ...rowsOf('src/gen5/scenery.fixtures.ts', { SCENERY: [SCENERY, ['scenery']] }),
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
  ...rowsOf('scripts/gen5-bw2-clients.fixtures.ts', {
    MAIN_C: [setupClients(MAIN_C, CLIENT_H, SETUPS.single), ['battle', 'single', 'clients']],
    'MAIN_C.double': [
      setupClients(MAIN_C, CLIENT_H, SETUPS.double),
      ['battle', 'double', 'clients'],
    ],
    SETUP_C: [setupIndices(SETUP_C), ['entry', 'setupIndices']],
  }),
  ...rowsOf('scripts/gen5-bw2-backgrounds.fixtures.ts', {
    BACKGROUND_INPUT: [backgroundNumbers(BACKGROUND_INPUT), ['entry', 'backgrounds']],
  }),
  ...rowsOf('scripts/gen5-bw2-pkm.fixtures.ts', {
    PKM_INPUT: [pkmNumbers(PKM_INPUT), ['pkm']],
  }),
  ...rowsOf('scripts/gen5-bw2-battle.fixtures.ts', {
    BATTLE_SOURCES: [battleNumbers(BATTLE_SOURCES), ['battle']],
  }),
  ...rowsOf('scripts/gen5-bw2-font.fixtures.ts', {
    FONT_INPUT: [fontNumbers(FONT_INPUT), ['font']],
  }),
  ...rowsOf('scripts/gen5-bw2-text.fixtures.ts', {
    TEXT_INPUT: [textNumbers(TEXT_INPUT), ['text']],
  }),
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
  ...rowsOf('scripts/gen5-bw2-skip.fixtures.ts', {
    SKIP_INPUT: [skipNumbers(SKIP_INPUT), ['skip']],
  }),
  ...rowsOf('scripts/gen5-bw2-scenery.fixtures.ts', {
    SCENERY_INPUT: [sceneryNumbers(SCENERY_INPUT), ['scenery']],
  }),
  ...rowsOf('scripts/gen5-bw2-flow.fixtures.ts', {
    FLOW_INPUT: [flowNumbers(FLOW_INPUT), ['flow']],
  }),
  {
    module: 'scripts/gen5-bw2-handlers.fixtures.ts',
    name: 'HANDLER_INPUT.movesC',
    value: switchNumbers({ ...HANDLER_INPUT, posH: EFFECTS_INPUT.posH }),
    path: ['flow'],
  },
  ...HANDLER_MODULES.flatMap((module) =>
    Array.from({ length: HANDLER_PUTS }, (_, k) => ({
      module: `scripts/${module}.fixtures.ts`,
      name: `the handlers' C [${String(k)}]`,
      value: handlerIds(k, module),
      path: ['text'],
    })),
  ),
  ...rowsOf('scripts/gen5-bw2-handler-moves.fixtures.ts', {
    HANDLER_MOVES_INPUT: [handlerMoves(HANDLER_MOVES_INPUT), ['effects']],
  }),
  ...rowsOf('scripts/gen5-bw2-move-conditions.fixtures.ts', {
    MOVE_CONDITIONS_INPUT: [moveConditions(MOVE_CONDITIONS_INPUT), ['effects', 'moveConditions']],
  }),
  ...rowsOf('scripts/gen5-bw2-field-effects.fixtures.ts', {
    FIELD_EFFECT_INPUT: [fieldEffects(FIELD_EFFECT_INPUT), ['effects', 'fieldEffects']],
  }),
  ...rowsOf('scripts/gen5-bw2-turn-check.fixtures.ts', {
    TURN_CHECK_INPUT: [turnCheck(TURN_CHECK_INPUT), ['effects', 'turnCheck']],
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
  {
    module: 'src/gen5/backend/replay-text.fixtures.ts',
    name: 'REPLAY_TEXT',
    value: REPLAY_TEXT,
    path: ['text'],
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
    module: 'scripts/gen5-bw2-growth.fixtures.ts',
    name: 'GROWTH_INPUT',
    value: growthNumbers(GROWTH_INPUT, GROWTH_SPECIES),
    path: ['growth'],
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
      'growth',
    ] as const
  ).map((key) => ({
    module: `src/gen5/backend/replay${key === 'text' ? '-text' : ''}.fixtures.ts`,
    name: `REPLAY_NUMBERS.${key}`,
    value: REPLAY_NUMBERS[key],
    path: [key],
  })),
]

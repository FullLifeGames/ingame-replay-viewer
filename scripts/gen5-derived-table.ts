// The derivation table of the check (scripts/gen5-derived.ts says why): one row per derive
// function or group of them, by its name, the exported functions it runs, the function on one
// input and the same function on build/gen5/bw2.json. A row's input comes from named fixtures
// modules (ADAPTER_NUMBERS, GAUGE, STAGE, ENTRY, CHECK_NUMBERS, REPLAY_NUMBERS, PKM, PARTY_NUMBERS,
// PLACES, TRAINER), so the table runs one input per function (three for gaugeChecks), not every
// input that a spec hands the function. The input that a spec builds in its own file, the NUMBERS
// of src/gen5/replay-run.test.ts, stands outside the table. The inputs of ours (the routine's
// build, the parties' bytes, a PID, an adapter's address) are the same on both sides. The numbers
// equal by construction stand in scripts/gen5-derived-ours.ts.
import { ADAPTER_NUMBERS } from '../src/gen5/adapter.fixtures.ts'
import { gen5Move } from '../src/gen5/backend/names.ts'
import { printedCommand } from '../src/gen5/backend/printed.ts'
import { GEN5_REPLAY_VERSION, type Gen5Replay } from '../src/gen5/backend/replay.ts'
import { REPLAY_NUMBERS } from '../src/gen5/backend/replay.fixtures.ts'
import { battleRefs } from '../src/gen5/battle-check.ts'
import { continueRoute } from '../src/gen5/continue-route.ts'
import { CHECK_NUMBERS } from '../src/gen5/battle-check.fixtures.ts'
import type { GaugeNumbers } from '../src/gen5/bw2-gauge-numbers.ts'
import type {
  AdapterNumbers,
  Bw2Numbers,
  EntryNumbers,
  PkmNumbers,
  ServerCmdTable,
  TextNumbers,
} from '../src/gen5/bw2-numbers.ts'
import { directEntry } from '../src/gen5/direct-entry.ts'
import { ENTRY, ROUTINE } from '../src/gen5/direct-entry.fixtures.ts'
import { park } from '../src/gen5/direct-park.ts'
import { partyChecks, partyWrites } from '../src/gen5/direct-party.ts'
import { takeover } from '../src/gen5/direct-takeover.ts'
import { discSteps, discWrites, stageChecks } from '../src/gen5/disc.ts'
import { STAGE } from '../src/gen5/disc.fixtures.ts'
import { gaugeChecks, hideWrites } from '../src/gen5/hp-numbers.ts'
import { GAUGE } from '../src/gen5/hp-numbers.fixtures.ts'
import {
  closeMenu,
  fillPositions,
  type Menu,
  type MenuNumbers,
  openMenu,
  reopenable,
} from '../src/gen5/menu.ts'
import { MENU_NUMBERS } from '../src/gen5/menu.fixtures.ts'
import { blockPlaces } from '../src/gen5/pkm-cipher.ts'
import { PKM, ROW_0_PID, ROW_2_PID, rowPids } from '../src/gen5/pkm.fixtures.ts'
import { replayPlan } from '../src/gen5/replay-plan.ts'
import { newGameRoute } from '../src/gen5/route.ts'
import { PLACES, TRAINER } from '../src/gen5/route.fixtures.ts'
import { armWrites, formattedCheck, pageWrites, textBox } from '../src/gen5/text-box.ts'
import { FALLBACK_CLASS } from '../src/gen5/trainer-class.ts'
import { trainerRoute } from '../src/gen5/trainer-route.ts'
import { moveLineIndex } from './gen5-bw2-text.ts'
import { JUMP_ROW } from './gen5-derived-jump.ts'
import { MON_ROWS } from './gen5-derived-moves.ts'
import { SCENERY_ROW } from './gen5-derived-scenery.ts'
import { partyAndHpRefs } from './gen5-derived-refs.ts'
import { turnCheckParts } from './gen5-derived-turn-check.ts'
import { PARTY_NUMBERS } from './gen5-moment-party.fixtures.ts'

/** A derivation: its name, the functions it runs as `file name`, the function on the fixture and
 * on the generated file, and the keys beyond the role keys whose numbers count. */
export interface Derivation {
  readonly name: string
  readonly functions: readonly string[]
  readonly ours: () => unknown
  readonly real: (file: Bw2Numbers) => unknown
  readonly keys?: readonly string[]
}

/** Two sides of an entry's parties, as many Pokémon as the specs write, of the layout's size. */
function partiesOf(entry: EntryNumbers) {
  const size = entry.layouts.PartyPkm?.size ?? 0
  const pkm = (seed: number) => Uint8Array.from({ length: size }, (_, i) => (seed + i) % 256)
  return { player: [pkm(1), pkm(2)], opponent: [pkm(3)] }
}

const NAMES = { player: 'Ann', opponent: 'Bo' }

/** The class of the shipped save's trainer: the park writes its number from the list. */
const opponentClass = FALLBACK_CLASS
/** The background the park writes for the table's entries: the one that sets the variant's flag, so
 * the flag's value shows its bit (#161). */
const background = 'tournament_final'

/** A film set of a single, where the disc's hide writes. */
const FILM = { background: 'studio_11_1', style: 'single' } as const

/** The direct entry of `entry` with the gauge's hide of the HP numbers, after no battle check. */
const entryOf = (entry: EntryNumbers, hpNumbers: GaugeNumbers) =>
  directEntry(
    entry,
    ROUTINE,
    {
      names: NAMES,
      parties: partiesOf(entry),
      style: 'single',
      hpNumbers,
      opponentClass,
      background,
    },
    [],
  )

/** The park of `entry` after its takeover. */
const parkOf = (entry: EntryNumbers) =>
  park(
    entry,
    takeover(entry, ROUTINE),
    { names: NAMES, parties: partiesOf(entry), style: 'single', opponentClass, background },
    [],
  )

/** The address at which the specs' adapter sits, and a pin of the replay; ours on both sides. */
const ADAPTER_AT = 0x02134000
/** The client's actions, where an answer points. */
const ACTIONS_AT = 0x02138000
const PIN = 'c0ffee'

/** The numbers a replay plan with a printed block reads. */
type PrintTable = ServerCmdTable & Pick<Bw2Numbers, 'text' | 'textBox'>

const BLOCKS = ['PkmBlockA', 'PkmBlockB', 'PkmBlockC', 'PkmBlockD']

/** The block places of the cipher spec's PIDs, and of one PID of each of the fixture's rows. */
const PIDS = [ROW_0_PID, ROW_2_PID, ...rowPids(PKM)]

const placesOf = (pkm: PkmNumbers) => PIDS.map((pid) => blockPlaces(pid, pkm))

const file = (path: string, name: string) => `${path} ${name}`
const GEN5 = 'src/gen5/'

export const DERIVED: readonly Derivation[] = [
  ...(
    [
      ['GAUGE', GAUGE],
      ['REPLAY_NUMBERS.gauge', REPLAY_NUMBERS.gauge],
    ] as const
  ).map(([label, gauge]) => ({
    name: `gaugeChecks(${label})`,
    functions: [file(`${GEN5}hp-numbers.ts`, 'gaugeChecks')],
    ours: () => gaugeChecks(gauge),
    real: (numbers: Bw2Numbers) => gaugeChecks(numbers.gauge),
  })),
  {
    name: 'hideWrites(GAUGE)',
    functions: [file(`${GEN5}hp-numbers.ts`, 'hideWrites')],
    ours: () => hideWrites(GAUGE),
    real: (numbers) => hideWrites(numbers.gauge),
  },
  {
    name: 'gaugeChecks and hideWrites(GAUGE, double)',
    functions: ['gaugeChecks', 'hideWrites'].map((name) => file(`${GEN5}hp-numbers.ts`, name)),
    ours: () => [gaugeChecks(GAUGE, 'double'), hideWrites(GAUGE, 'double')],
    real: ({ gauge }) => [gaugeChecks(gauge, 'double'), hideWrites(gauge, 'double')],
  },
  {
    name: 'discSteps(STAGE)',
    functions: ['discSteps', 'stageChecks', 'discWrites'].map((name) =>
      file(`${GEN5}disc.ts`, name),
    ),
    ours: () => [stageChecks(STAGE), discWrites(STAGE), discSteps(STAGE, FILM, undefined)],
    real: ({ stage }) => [stageChecks(stage), discWrites(stage), discSteps(stage, FILM, undefined)],
  },
  {
    name: 'textBox(REPLAY_NUMBERS.textBox)',
    functions: ['textBox', 'armWrites', 'formattedCheck', 'pageWrites'].map((name) =>
      file(`${GEN5}text-box.ts`, name),
    ),
    ours: () => textParts(REPLAY_NUMBERS.textBox),
    real: (numbers) => textParts(numbers.textBox),
  },
  {
    name: 'takeover(ENTRY)',
    functions: [file(`${GEN5}direct-takeover.ts`, 'takeover')],
    ours: () => takeover(ENTRY, ROUTINE),
    real: (numbers) => takeover(numbers.entry, ROUTINE),
  },
  {
    name: 'partyChecks(ENTRY)',
    functions: [file(`${GEN5}direct-party.ts`, 'partyChecks')],
    ours: () => partyChecks(ENTRY, takeover(ENTRY, ROUTINE).layout),
    real: (numbers) => partyChecks(numbers.entry, takeover(numbers.entry, ROUTINE).layout),
  },
  {
    name: 'partyWrites(ENTRY)',
    functions: [file(`${GEN5}direct-party.ts`, 'partyWrites')],
    ours: () => partyWrites(ENTRY, takeover(ENTRY, ROUTINE).layout, partiesOf(ENTRY)),
    real: ({ entry }) => partyWrites(entry, takeover(entry, ROUTINE).layout, partiesOf(entry)),
  },
  {
    name: 'park(ENTRY)',
    functions: [
      file(`${GEN5}direct-park.ts`, 'park'),
      file(`${GEN5}direct-party.ts`, 'partyCounts'),
    ],
    ours: () => parkOf(ENTRY),
    real: (numbers) => parkOf(numbers.entry),
  },
  {
    name: 'directEntry(ENTRY, GAUGE)',
    functions: [
      file(`${GEN5}direct-entry.ts`, 'directEntry'),
      file(`${GEN5}hp-numbers.ts`, 'numbersSteps'),
    ],
    ours: () => entryOf(ENTRY, GAUGE),
    real: (numbers) => entryOf(numbers.entry, numbers.gauge),
  },
  {
    name: 'battleRefs(CHECK_NUMBERS)',
    functions: [file(`${GEN5}battle-check.ts`, 'battleRefs')],
    ours: () => battleRefs(CHECK_NUMBERS),
    real: (numbers) => battleRefs(numbers),
  },
  {
    name: 'replayPlan(REPLAY_NUMBERS, ADAPTER_NUMBERS)',
    functions: [
      ...['replayPlan', 'replaySteps', 'menuSteps', 'blockSteps', 'answered'].map((name) =>
        file(`${GEN5}replay-plan.ts`, name),
      ),
      ...['holdWrites', 'adapterWrites', 'commandWrites'].map((name) =>
        file(`${GEN5}adapter.ts`, name),
      ),
    ],
    ours: () => planOf(REPLAY_NUMBERS, ADAPTER_NUMBERS),
    real: (numbers) => planOf(numbers, numbers),
  },
  JUMP_ROW,
  SCENERY_ROW,
  ...MON_ROWS,
  {
    name: 'openMenu(MENU_NUMBERS)',
    functions: ['openMenu', 'fillPositions', 'closeMenu', 'reopenable'].map((name) =>
      file(`${GEN5}menu.ts`, name),
    ),
    ours: () => menusOf(MENU_NUMBERS),
    real: (numbers) => menusOf(numbers),
  },
  {
    name: 'blockPlaces(PKM)',
    functions: [file(`${GEN5}pkm-cipher.ts`, 'blockPlaces')],
    ours: () => placesOf(PKM),
    real: (numbers) => placesOf(numbers.pkm),
    keys: BLOCKS,
  },
  {
    name: 'partyRefs(PARTY_NUMBERS)',
    functions: [
      file('scripts/gen5-moment-party.ts', 'partyRefs'),
      file('scripts/gen5-moment-hp.ts', 'hpRefs'),
      file('scripts/gen5-derived-refs.ts', 'partyAndHpRefs'),
    ],
    ours: () => partyAndHpRefs(PARTY_NUMBERS),
    real: (numbers) => partyAndHpRefs(numbers),
  },
  {
    name: 'newGameRoute(PLACES)',
    functions: [file(`${GEN5}route.ts`, 'newGameRoute')],
    ours: () => newGameRoute(PLACES, []),
    real: (numbers) => newGameRoute(numbers.route, []),
  },
  {
    name: 'continueRoute(TRAINER)',
    functions: [file(`${GEN5}continue-route.ts`, 'continueRoute')],
    ours: () => continueRoute(TRAINER, []),
    real: (numbers) => continueRoute(numbers.saveTrainer, []),
  },
  {
    name: 'trainerRoute(PLACES, TRAINER)',
    functions: [file(`${GEN5}trainer-route.ts`, 'trainerRoute')],
    ours: () => trainerRoute(PLACES, TRAINER),
    real: (numbers) => trainerRoute(numbers.route, numbers.saveTrainer),
  },
  {
    name: 'moveLineIndex(REPLAY_NUMBERS.text)',
    functions: [file('scripts/gen5-bw2-text.ts', 'moveLineIndex')],
    ours: () => moveLines(REPLAY_NUMBERS.text.moveMessage),
    real: (numbers) => moveLines(numbers.text.moveMessage),
  },
  {
    name: 'turnCheck',
    functions: [
      file(`${GEN5}backend/turn-check.ts`, 'turnsOf'),
      file(`${GEN5}backend/turn-check.ts`, 'turnCheckCommand'),
    ],
    ours: () => turnCheckParts(REPLAY_NUMBERS.effects),
    real: ({ effects }) => turnCheckParts(effects),
  },
]

/** Will-O-Wisp's own and foe line in the move bank by a move message rule (#142). */
const moveLines = (rule: TextNumbers['moveMessage']) => ({
  own: { value: moveLineIndex(rule, gen5Move('Will-O-Wisp'), 'own') },
  foe: { value: moveLineIndex(rule, gen5Move('Will-O-Wisp'), 'foe') },
})

/** The writes that open each of the player's menus at the specs' adapter, and that close a menu
 * and clear its limit at the specs' actions. */
const menusOf = (numbers: MenuNumbers) => ({
  open: (['turn', 'fainted', 'midTurn'] satisfies Menu[]).map((menu) =>
    openMenu(numbers, ADAPTER_AT, { menu, fill: fillPositions(numbers.battle.single, [0]) }),
  ),
  pair: openMenu(numbers, ADAPTER_AT, {
    menu: 'fainted',
    fill: fillPositions(numbers.battle.double, [0, 1]),
  }),
  close: closeMenu(numbers, ACTIONS_AT),
  reopen: reopenable(numbers, ACTIONS_AT),
})

/** The text box's guard, arm, format check and page writes. */
function textParts(box: Bw2Numbers['textBox']) {
  return {
    box: textBox(box),
    arm: armWrites(box),
    formatted: formattedCheck(box),
    page: pageWrites(box, 'Go'),
  }
}

/** A replay of a plain block and a printed one through `numbers`' text box. */
const replayOf = (numbers: PrintTable): Gen5Replay => ({
  version: GEN5_REPLAY_VERSION,
  hpNumbers: 'hidden',
  pin: PIN,
  style: 'single',
  trainers: NAMES,
  opponentClass,
  background,
  parties: { player: [], opponent: [] },
  blocks: [
    { name: 'b1', lines: [9], commands: [{ command: 'SC_UPDATE_HP_GAUGE', args: [1] }] },
    { name: 'b2', lines: [12], commands: [printedCommand(numbers)], print: 'Go' },
  ],
  textBox: numbers.textBox,
  fallbacks: [],
  dropped: [],
})

/** The whole play of that replay at the specs' adapter. */
const planOf = (numbers: PrintTable, adapter: AdapterNumbers) =>
  replayPlan(replayOf(numbers), {
    adapterNumbers: adapter,
    table: numbers,
    adapter: ADAPTER_AT,
    pin: PIN,
  })

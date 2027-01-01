// The derivation table's completeness (#138): every exported function of src/gen5/ and
// scripts/gen5-* that takes pokebw2's numbers and gives a check, a ref, a write, a step or a run
// plan must stand in the table (scripts/gen5-derived-table.ts) or below with its reason, as every
// fixtures module must stand in the fixtures' guard. A new derive function cannot slip past the
// derivations' check this way, and a row or a reason that names a function gone fails as well.
// The compiler's program is the typed-literal check's. Beside it, HAND_MOVE_IDS names each hand
// list of move IDs in the backend that stands generated nowhere, with the handlers that serve its
// moves or its reason (#195, #226).
import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'

import type ts from 'typescript'

import type { Served } from './gen5-bw2-move-ids.ts'
import { numbersDeclaration, partsOf } from './gen5-literals.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

const REPO = GEN5_PATHS.repo

/** The types of a plan: a function that gives one of them derives what the game reads. */
const PLAN_TYPES = new Set(['RamCheck', 'RamRef', 'MemoryWrite', 'MacroStep', 'RunPlan'])

/** How deep the walk into a return type goes, as `{ plan: { steps: MacroStep[] } }`. */
const PLAN_DEPTH = 3

/** A module of code, no spec and no fixtures module. */
const isCode = (file: string) =>
  file.endsWith('.ts') && !file.endsWith('.test.ts') && !file.endsWith('.fixtures.ts')

/** The code modules of src/gen5/ and the scripts' gen5-* modules, by absolute path. */
export const codeFiles = (): string[] => [
  ...readdirSync(join(REPO, 'src/gen5'), { recursive: true, encoding: 'utf8' })
    .filter(isCode)
    .map((file) => join(REPO, 'src/gen5', file)),
  ...readdirSync(join(REPO, 'scripts'))
    .filter((file) => file.startsWith('gen5-') && isCode(file))
    .map((file) => join(REPO, 'scripts', file)),
]

/** Whether a type is a numbers type, or an object type with one as a member. */
function holdsNumbers(type: ts.Type, checker: ts.TypeChecker): boolean {
  if (numbersDeclaration(type)) return true
  if (type.isUnion()) return type.types.some((part) => holdsNumbers(part, checker))
  return partsOf(type, checker).some(([, part]) => numbersDeclaration(part) !== undefined)
}

const nameOf = (type: ts.Type) => type.aliasSymbol?.getName() ?? type.getSymbol()?.getName()

/** Whether a type is or holds a plan type, `depth` levels down. */
function holdsPlan(type: ts.Type, checker: ts.TypeChecker, depth = PLAN_DEPTH): boolean {
  const name = nameOf(type)
  if (name !== undefined && PLAN_TYPES.has(name)) return true
  if (depth === 0) return false
  if (type.isUnion()) return type.types.some((part) => holdsPlan(part, checker, depth))
  return partsOf(type, checker).some(([, part]) => holdsPlan(part, checker, depth - 1))
}

/** Whether a call signature takes the numbers and gives a plan. */
function derives(signature: ts.Signature, checker: ts.TypeChecker): boolean {
  const takes = signature.getParameters().some((parameter) => {
    return holdsNumbers(checker.getTypeOfSymbol(parameter), checker)
  })
  return takes && holdsPlan(signature.getReturnType(), checker)
}

/** Every exported function of `files` with a call signature that `keeps`, as `file name`. */
function exportedOf(
  program: ts.Program,
  files: readonly string[],
  keeps: (signature: ts.Signature, checker: ts.TypeChecker) => boolean,
): string[] {
  const checker = program.getTypeChecker()
  return files.flatMap((file) => {
    const source = program.getSourceFile(file)
    const module = source && checker.getSymbolAtLocation(source)
    if (!module) return []
    return checker
      .getExportsOfModule(module)
      .filter((symbol) =>
        checker
          .getTypeOfSymbol(symbol)
          .getCallSignatures()
          .some((signature) => keeps(signature, checker)),
      )
      .map((symbol) => `${relative(REPO, file)} ${symbol.getName()}`)
  })
}

/** Every exported function of `files` that derives a plan from the numbers, as `file name`. */
export const derivingFunctions = (program: ts.Program, files: readonly string[]) =>
  exportedOf(program, files, derives)

/** Every exported function of `files`, as `file name`. */
export const exportedFunctions = (program: ts.Program, files: readonly string[]) =>
  exportedOf(program, files, () => true)

/** The derive functions that the table runs through another row or that need no row, each with
 * its reason. */
export const NOT_DERIVED: Readonly<Record<string, string>> = {
  'src/gen5/direct-takeover.ts stageRef':
    "the stage word of the routine's block, which takeover(ENTRY)'s row watches and checks",
  'src/gen5/live-plan.ts closeRun':
    'closeMenu, the answered check and reopenable at the adapter that the run reads: the ' +
    'openMenu and replayPlan rows run them',
  'src/gen5/live-plan.ts holdRun':
    'holdWrites and the answered check at the adapter that the run reads, or closeRun at the ' +
    'actions that it reads: the replayPlan and openMenu rows run them',
  'src/gen5/live-plan.ts roundRun':
    'blockSteps, refusalBlocks and openMenu at the adapter that the run reads: the replayPlan ' +
    'and openMenu rows run them',
  'src/gen5/live-plan.ts sceneryRun':
    'the steps of scenerySteps that it is handed, and the answered check at the adapter that the ' +
    'run reads: the scenerySteps and replayPlan rows run them',
  'src/gen5/replay-plan.ts replayEntry':
    "directEntry on the replay's sealed parties: the directEntry row runs the plan, and the " +
    'sealing gives bytes, which the check leaves out',
  'src/gen5/replay-run.ts entryRun':
    "replayEntry with battleRefs' checks and watch: the directEntry and battleRefs rows run both",
  'src/gen5/replay-run.ts playRun':
    "replayPlan or menuSteps with battleRefs' watch: the replayPlan and battleRefs rows run both",
  'src/gen5/jump-run.ts jumpRun':
    "jumpSteps at the client and the adapter that the run reads, with battleRefs' watch: the " +
    'jumpSteps and battleRefs rows run both',
  'src/gen5/jump-run.ts arriveRun':
    'the steps to the turn of jumpSteps, at the client and the adapter that the page reads: the ' +
    'jumpSteps row runs them',
  'scripts/gen5-moment-args.ts firstRun':
    "continueRoute with the refs it is handed, or a state's wait: the continueRoute row runs it",
  'scripts/gen5-moment-blocks.ts blocksScene':
    'replayPlan at the adapter that the run reads: the replayPlan row runs the plan',
  'scripts/gen5-moment-direct.ts sessionPlan':
    'firstRun or directEntry with the parties it is handed: the rows of both run them',
  'scripts/gen5-moment-plan.ts momentSteps':
    "menuSteps and blockSteps on a moment's commands: the replayPlan row runs both",
  'scripts/gen5-scenery-plan.ts changeRun':
    'scenerySteps between two marks: the scenerySteps row runs it',
  'scripts/gen5-scenery-battle.ts menuStep':
    'openMenu at the adapter that the run reads: the openMenu row runs it',
  'scripts/gen5-scenery-plan.ts walkRun':
    'scenerySteps with a pose for each place, between marks: the scenerySteps row runs it',
  'scripts/gen5-scenery-plan.ts lastPickSteps':
    'the answered check at the adapter that the run reads: the replayPlan row runs it',
  'scripts/gen5-moment-session.ts watchOf':
    "battleRefs' watch and the server's and front Pokémon's words behind the run's readings; no " +
    'spec runs it on a fixture, so no tracked number derives from it',
}

/** A row of the table as completeness reads it: the functions it runs. */
interface ListingRow {
  readonly functions: readonly string[]
}

/** The code's functions as completeness reads them: the derive ones and every exported one. */
interface CodeFunctions {
  readonly deriving: readonly string[]
  readonly exported: readonly string[]
}

/** The derive functions that stand neither in a row nor among the reasons, a row's function that
 * the code no longer exports, and a reason for a function that no longer derives. A row may run
 * a function that gives no plan, as blockPlaces gives a block's places. */
export function completeness(
  code: CodeFunctions,
  rows: readonly ListingRow[],
  reasons: Readonly<Record<string, string>>,
): { unlisted: string[]; stale: string[] } {
  const run = rows.flatMap(({ functions }) => functions)
  const listed = new Set([...run, ...Object.keys(reasons)])
  const stale = [
    ...run.filter((name) => !code.exported.includes(name)),
    ...Object.keys(reasons).filter((name) => !code.deriving.includes(name)),
  ]
  return { unlisted: code.deriving.filter((name) => !listed.has(name)), stale }
}

/** A declaration that plays the sequence of the moves its handlers serve, which
 * scripts/gen5-hand-lists-real.test.ts holds to pokebw2's tables (#226). */
const by = (...handlers: string[]): Served => ({ handlers })
/** Yawn, whose condition the move's data gives, with no handler of its own to read a list from. */
const YAWN = "one move's own sequence, which no handler serves: its data gives the condition"
/** A declaration whose string a move's ID shares by chance. */
const NOT_A_MOVE = 'a name of ours or of the log that a move shares, not a move'

/** The backend's top-level declarations that hold a Gen 5 move ID (scripts/gen5-bw2-move-ids.ts)
 * and stand in no hand list of scripts/gen5-hand-lists.ts, each with the handlers that serve its
 * moves or a written reason (#195, #226). A list the generator can read from pokebw2's handlers
 * goes there, as the trapping moves did. */
export const HAND_MOVE_IDS: Readonly<Record<string, string | Served>> = {
  'src/gen5/backend/absorb.ts stickyHold':
    "Knock Off at Sticky Hold's reaction: no ability handler compares a move with MOVE_KNOCK_OFF",
  'src/gen5/backend/ally-switch.ts allySwitch': by('HandlerAllySwitch'),
  'src/gen5/backend/bars.ts barStart': {
    handlers: ['HandlerDisable', 'HandlerTorment', 'HandlerImprison'],
    beside: { healblock: "Heal Block's value comes from the move's data; no handler starts it" },
  },
  'src/gen5/backend/bars.ts ENDS':
    'the ends of the conditions that the menu bars, each with its own line: no handler lists them',
  'src/gen5/backend/mental-herb.ts CURED':
    "the Mental Herb's conditions (GetMentalHerbCondition, a table and no handler) that play here",
  'src/gen5/backend/bars.ts STOPS':
    'the moves whose bar ServerDisplay_MoveFailMessage words by cause: no handler lists them',
  'src/gen5/backend/charge-lines.ts SKY_DROP': by('HandlerSkyDropGrab'),
  'src/gen5/backend/bars-battle-testing.ts isOwnUsed':
    'Mimic, by its ID in the simulator, whose slot the writer leaves out',
  'src/gen5/backend/conditions.ts PERISH_SONG': by('HandlerPerishSongStart'),
  'src/gen5/backend/conditions.ts perishSong': by('HandlerPerishSongStart'),
  'src/gen5/backend/conditions.ts destinyBondReady': by('HandlerDestinyBondReady'),
  'src/gen5/backend/conditions.ts encoreOrTaunt': by('HandlerEncore', 'HandlerTaunt'),
  'src/gen5/backend/conditions.ts tauntBlock': by('HandlerTaunt'),
  'src/gen5/backend/conditions.ts drowsy': YAWN,
  'src/gen5/backend/conditions.ts yawnEndBefore': YAWN,
  'src/gen5/backend/conditions.ts COUNT_ENDS': by('HandlerEncore', 'HandlerTaunt'),
  'src/gen5/backend/effect-lines.ts MOVE_LINES': NOT_A_MOVE,
  'src/gen5/backend/faints.ts isDestinyBondTaking': by('HandlerDestinyBondDamage'),
  'src/gen5/backend/fallbacks.ts WHY': NOT_A_MOVE,
  'src/gen5/backend/field.ts isSafeguard': by('HandlerSafeguard'),
  'src/gen5/backend/hidden.ts endsCharge': {
    handlers: ['HandlerSmackDown'],
    beside: { confusion: 'the status as the log writes it, not the move' },
  },
  'src/gen5/backend/hidden.ts gravity': by('HandlerGravity'),
  'src/gen5/backend/hit-items.ts enduredBy': by('HandlerEndure'),
  'src/gen5/backend/hit-items.ts endured': by('HandlerEndure'),
  'src/gen5/backend/items.ts knockedOff': by('HandlerKnockOff'),
  'src/gen5/backend/items.ts isUseOf': NOT_A_MOVE,
  'src/gen5/backend/items.ts confusingHeal': NOT_A_MOVE,
  'src/gen5/backend/menu-bars.ts clientBars':
    "Taunt's, Heal Block's and Gravity's standing conditions, which the menu reads by itself",
  'src/gen5/backend/menu-bars.ts encored': by('HandlerEncore'),
  'src/gen5/backend/menu-bars.ts itemRests':
    "Magic Room's and Embargo's standing conditions, under which the client ignores the item",
  'src/gen5/backend/menu-bars.ts sealed': by('HandlerImprison'),
  'src/gen5/backend/move-effects.ts STALLING_LINES':
    "Protect's and Endure's lines, each by its own handler; the log names Detect's as Protect's",
  'src/gen5/backend/move-effects.ts singleTurn': by('HandlerHelpingHandReady', 'HandlerFocuspunch'),
  'src/gen5/backend/move-effects.ts block': by('HandlerProtect'),
  'src/gen5/backend/moves.ts playedOf': NOT_A_MOVE,
  'src/gen5/backend/names.ts PLAYED_CALLER':
    'the one caller whose call plays: HandlerSleepTalk sets no message of its own (#162)',
  'src/gen5/backend/names.ts REMEMBERED_CALLER':
    "the one caller whose call Showdown's client remembers in the known moves (#195): no handler decides what the known moves hold",
  'src/gen5/backend/names.ts HIDDEN_POWER':
    "the lookup of one move's entry, which every typed Hidden Power of the log names",
  'src/gen5/backend/pursuit.ts isPursuit': by('HandlerPursuitStart'),
  'src/gen5/backend/residual.ts seeded': by('HandlerLeechSeed'),
  'src/gen5/backend/residual.ts sapped': by('HandlerLeechSeed'),
  'src/gen5/backend/residual.ts drained': by('HandlerLeechSeed'),
  'src/gen5/backend/residual.ts wish': by('HandlerWish'),
  'src/gen5/backend/residual.ts seedFreed': by('HandlerLeechSeed'),
  'src/gen5/backend/revealed.ts STRUGGLE':
    'the move a Pokémon uses with none left, never one of its known moves',
  'src/gen5/backend/revealed.ts SKILL_SWAP':
    "the move whose line shows both Pokémon's abilities, a dropped line",
  'src/gen5/backend/seals.ts isSeal': by('HandlerImprison'),
  'src/gen5/backend/shown-moves.ts REPLACED':
    'the moves that give their own slot to another move: no handler lists them',
  'src/gen5/backend/shown-moves.ts mimicked': 'the start of Mimic as the log writes it',
  'src/gen5/backend/shown-moves.ts stopperOf': 'the cause of a `cant` line as the log writes it',
  'src/gen5/backend/stats.ts bellyDrumCost': by('HandlerBellyDrum'),
  'src/gen5/backend/stats.ts statChange': by('HandlerBellyDrum'),
  'src/gen5/backend/status.ts isRest': by('HandlerRest'),
  'src/gen5/backend/status.ts isConfusion': NOT_A_MOVE,
  'src/gen5/backend/substitute.ts isSubstitute':
    "Substitute's own sequence, which no handler serves: the server runs it by the move's data",
  'src/gen5/backend/types-now.ts roosts': by('HandlerRoost'),
  'src/gen5/backend/used-moves.ts barsMove':
    "Torment's and Disable's standing conditions, which leave the PP of the move they bar",
  'src/gen5/backend/used-moves.ts isAction': NOT_A_MOVE,
  'src/gen5/backend/used-moves.ts isBideTurn':
    'Bide, whose later turns the log writes with no move line: no handler lists it',
  'src/gen5/backend/used-moves.ts usedUnderTorment':
    "Torment's standing condition, under which the menu reads the last move",
}

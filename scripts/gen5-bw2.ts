// Generates build/gen5/bw2.json, the Gen 5 spike's numbers of Black 2 (USA) (#72, D4), from
// pokebw2 at its pin (gen5-bw2-source.ts): the addresses S6 needs, the adapter and server command
// enums, each argument format's puts, the message rules, the adapter's layout, the route's places
// in the map's events, the tile of the shipped save's trainer, the player's client and the
// opponent's with each side's setup index (#93), the direct entry's numbers and a Pokémon's data
// format (#97), the battle's constants, the mon-ID rule, the setup flag and the characters of the
// battle's fonts (#106), the labels of the battle's standard and set text banks, each line the
// backend sends held to what its function puts, and the flow's damage kinds and heal effect (#107),
// recall effects and faint flag (#108), the numbers of the effects' sequences and the lines of the
// effects (#109), the battle view's text box, where a line Black 2 lacks prints (#118), and the
// places of the battle's gauge that hide the near box's HP numbers (#137), the form of each
// forme (#140), a move's switch, the abilities at a move's no-effect check, the moves whose type the
// server sets in battle, the moves Sticky Hold takes out and the move line's rule (#142), the
// player's answer to a menu (#175), the places of the stage that hide a film set's disc (#182), the
// client's switch to the game's own skip (#223), the places, functions and lights of the change of
// the scenery (#273), each species' growth rate with the experience of each rate by level (#199),
// and what the turn check of the conditions carries (#202).
// Each key is the part one reader makes and one consumer takes whole, with its own type and
// fixture. So StrBuf and CHAR_EOM stand twice, under entry for the names the direct entry writes
// and under textBox for the lines the text box prints, both read from the same source;
// scripts/gen5-bw2-text-real.test.ts holds the two equal.
// The checkout lives in .cache/gen5/pokebw2/ and the output in build/gen5/; nothing of pokebw2 is
// committed.
// Usage: node scripts/gen5-bw2.ts [--checkout <dir>] [--quiet] (fetches on the first run). With
// --quiet the report gives the pin, counts and checks and no number of pokebw2, as CI's public log
// needs.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { parseArgs } from 'node:util'

import {
  type ArgFormat,
  BW2_NUMBERS_VERSION,
  type Bw2Numbers,
  type FieldLayout,
  type StructLayout,
} from '../src/gen5/bw2-numbers.ts'
import {
  defineValue,
  enumAround,
  parseFormatTable,
  parseSymbols,
  pickSymbols,
} from './gen5-bw2-c.ts'
import { ACTION_SOURCES, actionNumbers } from './gen5-bw2-action.ts'
import { BACKGROUND_SOURCES, type BackgroundInput, ZONE_FILES } from './gen5-bw2-backgrounds.ts'
import { battleNumbers } from './gen5-bw2-battle.ts'
import { checkEffectLiterals } from './gen5-bw2-effect-literals.ts'
import { EFFECT_SOURCES, effectNumbers } from './gen5-bw2-effects.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import { fieldEffects } from './gen5-bw2-field-effects.ts'
import { MOVE_CONDITION_SOURCES, moveConditions } from './gen5-bw2-move-conditions.ts'
import { checkPartyRoom } from './gen5-bw2-mon-ids.ts'
import { checkPlayerClient } from './gen5-bw2-clients.ts'
import { BATTLE_OVERLAY, BOOT_LINKS, ENTRY_SOURCES, entryNumbers } from './gen5-bw2-entry.ts'
import { FLOW_SOURCES, flowNumbers } from './gen5-bw2-flow.ts'
import { GAUGE_SOURCES, gaugeNumbers } from './gen5-bw2-gauge.ts'
import { checkBackendLines } from './gen5-bw2-lines.ts'
import { FONT_SOURCES, fontNumbers } from './gen5-bw2-font.ts'
import { FORM_FILES, formNumbers } from './gen5-bw2-forms.ts'
import { GROWTH_FILES, growthOfSources } from './gen5-bw2-growth.ts'
import { ROUTE_MAP, routePlaces } from './gen5-bw2-field.ts'
import { PKM_SOURCES, pkmNumbers } from './gen5-bw2-pkm.ts'
import { parseArgFormats, parseMessageRules } from './gen5-bw2-put.ts'
import { fullLines, quietLines, report } from './gen5-bw2-report.ts'
import { checkout, listedReader, POKEBW2, type Pokebw2Read } from './gen5-bw2-source.ts'
import { structLayout } from './gen5-bw2-struct.ts'
import { switchNumbers } from './gen5-bw2-switch.ts'
import { TEXT_SOURCES, textNumbers } from './gen5-bw2-text.ts'
import { TEXT_BOX_SOURCES, textBoxNumbers } from './gen5-bw2-textbox.ts'
import { STAGE_SOURCES, stageNumbers } from './gen5-bw2-stage.ts'
import { TURN_CHECK_SOURCES, turnCheck } from './gen5-bw2-turn-check.ts'
import { SAVE_TRAINER, saveTrainer } from './gen5-bw2-trainer.ts'
import { SCENERY_SOURCES, sceneryNumbers } from './gen5-bw2-scenery.ts'
import { SKIP_SOURCES, skipNumbers } from './gen5-bw2-skip.ts'
import { GEN5_PATHS } from './gen5-paths.ts'

/** The symbols the spike reads or names: the adapter list, the server's and the client's loops,
 * and the client's handlers of the commands S6 sends. All live in overlay 167. */
export const SYMBOL_NAMES = [
  'sAdapters',
  'sCommMode',
  'sCmdFormats',
  'sServerCmdTable',
  'BtlAdapter_SetCmd',
  'BtlAdapter_GetRecvCmd',
  'BtlAdapter_GetRecvData',
  'BtlAdapter_SetReturnData',
  'BattleServer_Main',
  'BattleServer_SetProc',
  'BattleServer_NoOp',
  'BattleServer_ProcSelectAction',
  'BattleServer_BroadcastCmdData',
  'BattleClient_MainProcNormal',
  'BattleClient_ServerCmdLoop',
  'BtlServerCmdQueue_Read',
  'BattleClient_ScOpSubtractHp',
  'BattleClient_ScOpAddHp',
  'BattleClient_ScMoveAnim',
  'BattleClient_ScDamage',
  'BattleClient_ScUpdateHpGauge',
  'BattleClient_ScMoveMsg',
  'BattleClient_ScMsgStd',
  'BattleClient_ScMsgSet',
  'BtlString_FormatMoveMsg',
  'BtlString_FormatStdMsgArgs',
]

/** The adapter's members that the spike reads or writes (src/gen5/adapter.ts, battle-check.ts). */
const ADAPTER_MEMBERS = [
  'returnData',
  'returnSize',
  'returned',
  'isNet',
  'clientId',
  'state',
  'cmd',
  'sendCmd.cmd',
  'sendCmd.size',
  'sendCmd.data',
]

/** The byte and the bits a one-byte bit-field covers, or undefined for any other field. */
function bitsOf(
  field: FieldLayout | undefined,
): { offset: number; from: number; to: number } | undefined {
  if (field?.bit === undefined || field.bits === undefined || field.size !== 1) return undefined
  return { offset: field.offset, from: field.bit, to: field.bit + field.bits }
}

/** True when both are bit-fields of the same byte and their bits do not overlap. */
function shareOneByte(a: FieldLayout | undefined, b: FieldLayout | undefined): boolean {
  const [x, y] = [bitsOf(a), bitsOf(b)]
  if (x === undefined || y?.offset !== x.offset) return false
  return x.to <= y.from || y.to <= x.from
}

/** Throws when the adapter's layout looks misread: a member the spike needs is missing, an
 * offset falls back in declaration order, a member runs past the struct, or `returned` and
 * `isNet` are not two bit-fields of one byte. Needs no number of pokebw2. */
export function checkAdapterLayout(layout: StructLayout): void {
  const missing = ADAPTER_MEMBERS.filter((name) => layout.fields[name] === undefined)
  if (missing.length > 0) throw bw2Error(`the adapter's layout lacks ${missing.join(', ')}`)
  let last = { name: '', offset: 0 }
  for (const [name, field] of Object.entries(layout.fields)) {
    if (field.offset < last.offset) {
      throw bw2Error(`${name} lies before ${last.name}, an earlier member`)
    }
    if (field.offset + field.size > layout.size) {
      throw bw2Error(`${name} ends past the adapter's size`)
    }
    last = { name, offset: field.offset }
  }
  if (!shareOneByte(layout.fields.returned, layout.fields.isNet)) {
    throw bw2Error('returned and isNet are not two bit-fields of one byte')
  }
}

/** The table's entries once every command below the bound has a known format. */
export function checkCommandFormats(
  commands: Readonly<Record<string, number>>,
  bound: string,
  entries: Readonly<Record<string, string>>,
  formats: Readonly<Record<string, ArgFormat>>,
): Record<string, string> {
  const limit = commands[bound]
  if (limit === undefined) throw bw2Error(`the format table's bound ${bound} is no command`)
  for (const [name, value] of Object.entries(commands)) {
    if (value < limit && entries[name] === undefined) {
      throw bw2Error(`${name} has no entry in the format table`)
    }
  }
  for (const [name, format] of Object.entries(entries)) {
    if (commands[name] === undefined) throw bw2Error(`the format table names ${name}, no command`)
    if (formats[format] === undefined) throw bw2Error(`${name}'s format ${format} is no format`)
  }
  return { ...entries }
}

/** The files the generator parses, by the role each plays. */
const SOURCES = {
  symbols: `config/b2_us/arm9/overlays/${BATTLE_OVERLAY}/symbols.txt`,
  adapterC: 'src/battle/btl_adapter.c',
  queueC: 'src/battle/btl_server_cmd.c',
  serverC: 'src/battle/btl_server.c',
  mainC: 'src/battle/btl_main.c',
  adapterH: 'include/battle/btl_adapter.h',
  queueH: 'include/battle/btl_server_cmd.h',
  serverH: 'include/battle/btl_server.h',
  mainH: 'include/battle/btl_main.h',
  clientH: 'include/battle/btl_client.h',
  pokeparamH: 'include/battle/btl_pokeparam.h',
  mapEvents: ROUTE_MAP.events,
  mapScript: ROUTE_MAP.script,
  trainerEvents: SAVE_TRAINER.events,
  trainerList: SAVE_TRAINER.trainers,
  trainerScript: SAVE_TRAINER.script,
  ...ENTRY_SOURCES,
  ...PKM_SOURCES,
  ...FONT_SOURCES,
  ...TEXT_SOURCES,
  ...FLOW_SOURCES,
  ...EFFECT_SOURCES,
  ...MOVE_CONDITION_SOURCES,
  ...TURN_CHECK_SOURCES,
  ...TEXT_BOX_SOURCES,
  ...GAUGE_SOURCES,
  ...STAGE_SOURCES,
  ...SKIP_SOURCES,
  ...SCENERY_SOURCES,
  ...ACTION_SOURCES,
}

type Sources = Record<keyof typeof SOURCES, string> & {
  bootLinks: Record<string, string>
  formFiles: Record<string, string>
  growthFiles: Record<string, string>
  backgrounds: BackgroundInput
}

const readAll = (read: Pokebw2Read, paths: Readonly<Record<string, string>>) =>
  Object.fromEntries(Object.entries(paths).map(([role, path]) => [role, read(path)]))

/** Every file the generator parses, read through `read` before any parsing: the link files of
 * the boot overlays by overlay name, the forms' files by role (gen5-bw2-forms.ts), and the
 * backgrounds' files by role with each zone's file by its name (gen5-bw2-backgrounds.ts). */
export function readSources(read: Pokebw2Read): Sources {
  return {
    ...readAll(read, SOURCES),
    bootLinks: readAll(read, BOOT_LINKS),
    formFiles: readAll(read, FORM_FILES),
    growthFiles: readAll(read, GROWTH_FILES),
    backgrounds: { ...readAll(read, BACKGROUND_SOURCES), zones: readAll(read, ZONE_FILES) },
  } as Sources
}

/** What @pkmn's species and pokebw2's folders give: each forme's form and each species' growth. */
const speciesNumbers = (sources: Sources) => ({
  forms: formNumbers(sources.formFiles),
  growth: growthOfSources(sources),
})

/** The places of the running battle's view and client that the page writes. */
const viewNumbers = (sources: Sources) => ({
  gauge: gaugeNumbers(sources),
  stage: stageNumbers(sources),
  skip: skipNumbers(sources),
  scenery: sceneryNumbers(sources),
})

/** The effects' numbers with those that read more files of their own. */
const effectsOf = (sources: Sources, effects: ReturnType<typeof effectNumbers>) => ({
  ...effects,
  moveConditions: moveConditions(sources),
  turnCheck: turnCheck(sources),
  fieldEffects: fieldEffects(sources),
})

function parse(sources: Sources): Bw2Numbers {
  const { adapterC, queueC, queueH } = sources
  const ov167 = parseSymbols(sources.symbols, 'ov167')
  const serverCommands = enumAround(queueH, 'SC_MOVE_MSG')
  const messages = parseMessageRules(queueC, defineValue(queueH, 'SC_MSG_ARG_END'))
  const codes = enumAround(queueC, 'SC_ARGS_NONE')
  const argFormats = parseArgFormats(queueC, codes, messages.formats)
  const table = parseFormatTable(queueC, 'sCmdFormats')
  const adapter = structLayout(adapterC, 'BtlAdapter')
  checkAdapterLayout(adapter)
  const battle = battleNumbers(sources)
  checkPlayerClient(battle.single.clients, sources.setupC)
  const pkm = pkmNumbers(sources)
  checkPartyRoom(battle.monIds, pkm.constants.PARTY_SIZE ?? Infinity)
  const text = textNumbers(sources)
  const font = fontNumbers(sources)
  checkBackendLines(sources, text)
  const effects = effectNumbers(sources, battle.constants)
  checkEffectLiterals(sources, {
    items: pkm.items,
    constants: battle.constants,
    hideWindow: effects.hideWindow,
    addEffects: effects.addEffects,
  })
  return {
    version: BW2_NUMBERS_VERSION,
    pokebw2: { ...POKEBW2 },
    symbols: pickSymbols(ov167, SYMBOL_NAMES),
    adapterCommands: enumAround(sources.adapterH, 'BTL_ACMD_SERVER_CMD'),
    adapterStates: enumAround(adapterC, 'BTL_ADAPTER_STATE_SEND'),
    serverCommands,
    argFormats,
    commandFormats: checkCommandFormats(serverCommands, table.bound, table.entries, argFormats),
    messages,
    queueSize: defineValue(queueH, 'BTL_SERVER_CMD_QUE_SIZE'),
    adapter,
    battle,
    route: routePlaces(sources.mapEvents, sources.mapScript),
    saveTrainer: saveTrainer({
      events: sources.trainerEvents,
      trainers: sources.trainerList,
      script: sources.trainerScript,
    }),
    entry: entryNumbers({
      ...sources,
      battleSymbols: sources.symbols,
      battleOverlay: BATTLE_OVERLAY,
    }),
    pkm,
    font,
    text,
    flow: { ...flowNumbers(sources), ...switchNumbers(sources) },
    effects: effectsOf(sources, effects),
    textBox: textBoxNumbers({ ...sources, standard: text.standard, chars: font.chars }),
    ...viewNumbers(sources),
    ...speciesNumbers(sources),
    action: actionNumbers(sources),
  }
}

function main(): void {
  const { values } = parseArgs({
    options: {
      checkout: { type: 'string', default: GEN5_PATHS.pokebw2 },
      quiet: { type: 'boolean', default: false },
    },
  })
  const numbers = parse(readSources(listedReader(checkout(values.checkout))))
  mkdirSync(dirname(GEN5_PATHS.bw2Json), { recursive: true })
  writeFileSync(GEN5_PATHS.bw2Json, `${JSON.stringify(numbers, null, 2)}\n`)
  report([
    ...(values.quiet ? quietLines(numbers) : fullLines(numbers)),
    'wrote build/gen5/bw2.json',
  ])
}

if (import.meta.main) main()

// The numbers of the direct battle start (#97) from pokebw2 at its pin: the functions the routine
// calls with the address each takes, the data the page compares and hands over, the constants by
// name, the layouts the page and the routine write through, each side's index in the setup
// (gen5-bw2-clients.ts), and the battle overlay's span, where the routine lives until the battle
// loads there. Part of build/gen5/bw2.json; nothing of pokebw2 is committed, and the errors name
// roles and show no number.
import type {
  Bw2Symbol,
  EntryFunction,
  EntryNumbers,
  Sides,
  StructLayout,
} from '../src/gen5/bw2-numbers.ts'
import { type SetupSide, WORD } from '../src/gen5/setup-chain.ts'
import { FALLBACK_CLASS } from '../src/gen5/trainer-class.ts'
import { defineValue, enumAround, parseSymbols, pickSymbols } from './gen5-bw2-c.ts'
import { type BackgroundInput, backgroundNumbers } from './gen5-bw2-backgrounds.ts'
import { setupIndices } from './gen5-bw2-clients.ts'
import { bw2Error } from './gen5-bw2-error.ts'
import {
  checkApart,
  checkBootOverlays,
  gameInitOverlays,
  linkSpan,
  overlayName,
} from './gen5-bw2-span.ts'
import { checkedLayout } from './gen5-bw2-struct.ts'
import { listConstants } from './gen5-bw2-trainer.ts'
import { trainerPictures } from './gen5-bw2-trainer-pictures.ts'

const ARM9 = 'config/b2_us/arm9'
const OVERLAYS = `${ARM9}/overlays`

/** The overlay of the battle, whose symbols (`symbols` in gen5-bw2.ts) and link file the
 * generator reads; the battle overlay's define must name it. */
export const BATTLE_OVERLAY = 'ov167'
/** The overlay of the boot screens, whose proc table the takeover check compares. */
const BOOT_SCREENS_OVERLAY = 'ov162'

/** The files the entry's numbers come from, by role. */
export const ENTRY_SOURCES = {
  arm9Symbols: `${ARM9}/symbols.txt`,
  bootScreensSymbols: `${OVERLAYS}/${BOOT_SCREENS_OVERLAY}/symbols.txt`,
  battleLink: `${OVERLAYS}/${BATTLE_OVERLAY}/delinks.txt`,
  gameMainC: 'src/system/main.c',
  procsysC: 'src/gfl/procsys.c',
  heapH: 'include/gfl/heap.h',
  overlayH: 'include/gfl/overlay.h',
  soundH: 'include/gfl/sound.h',
  strbufC: 'src/gfl/strbuf.c',
  setupH: 'include/system/btl_setup.h',
  regulationH: 'include/system/regulation.h',
  pmsH: 'include/system/pms_data.h',
  fieldEventH: 'include/system/field_event.h',
  mathH: 'lib/nitro/include/nitro/math.h',
  partyH: 'include/pml/poke_party.h',
  mailH: 'include/pml/mail.h',
  playerInfoH: 'include/save/player_info.h',
  configH: 'include/save/config.h',
  battleProcH: 'include/battle/battle_proc.h',
  trainerClasses: 'generated/trainer_classes.txt',
  trainerToolC: 'src/system/tr_tool.c',
  printsysC: 'src/system/printsys.c',
  setupC: 'src/system/btl_setup.c',
  battleH: 'include/constants/battle.h',
  soundList: 'generated/sound.txt',
}

/** The link files of the overlays GameInit loads, by overlay name; the generator checks
 * GameInit's loads against these names. */
export const BOOT_LINKS: Readonly<Record<string, string>> = {
  ov012: `${OVERLAYS}/ov012/delinks.txt`,
  ov027: `${OVERLAYS}/ov027/delinks.txt`,
}

/** The texts of ENTRY_SOURCES by role, the battle overlay's symbols and name, the boot overlays'
 * link files by overlay name, and the backgrounds' files (gen5-bw2-backgrounds.ts). */
export type EntryInput = Record<keyof typeof ENTRY_SOURCES, string> & {
  battleSymbols: string
  battleOverlay: string
  bootLinks: Readonly<Record<string, string>>
  backgrounds: BackgroundInput
}

/** The functions the routine calls: the queue and the replace of the proc manager, the game
 * data's and the battle setup's constructors, the field status's reset, the setup of a one-on-one
 * trainer battle, the music, and the switch that turns both displays on, which the boot screens
 * call on a normal boot and the battle never does. All live in the ARM9's static module. */
export const ENTRY_FUNCTIONS = [
  'GCTX_ProcMgrQueueProc',
  'GCTX_ProcMgrReplaceProc',
  'GameData_Create',
  'BtlSetup_Create',
  'ResetBtlFieldStatus',
  'BtlSetup_SetTrainer1v1Single',
  'GFL_SndBGMPlay',
  'GFL_BGSysEnableEngines',
]

/** The proc manager's pointer, the boot proc's table, and the param and table the boot proc
 * queues first, which the takeover check compares; and the battle proc's table. */
const ENTRY_DATA = {
  arm9: ['sGameProcManager', 'EVENT_TITLE_FUNCS', 'sBootScreensParam'],
  bootScreens: ['BOOT_SCREENS_PROC_FUNCTIONS'],
  battle: ['BATTLE_PROC_FUNCTIONS'],
}

/** The structs the page and the routine write through: the sources each is laid out from, and
 * the members the entry reads, which each must have. */
const LAYOUTS: Readonly<
  Record<string, { from: (keyof typeof ENTRY_SOURCES)[]; members: string[] }>
> = {
  GameProcManager: {
    from: ['procsysC', 'heapH'],
    members: ['queued', 'nextOverlayId', 'nextFunctions', 'nextParam'],
  },
  BtlSetup: {
    from: ['setupH', 'regulationH', 'pmsH', 'mathH'],
    members: [
      'battleStyle',
      'flags',
      'fieldSituation.bgm',
      'fieldSituation.env.bgType',
      'fieldSituation.env.terrain',
      'fieldSituation.env.zoneId',
      'fieldSituation.env.season',
      'fieldSituation.env.hour',
      'alternateFieldVariant',
      'party',
      'playerInfo',
      'trainers',
      'gameData',
      'config',
    ],
  },
  BtlSetupTrainer: { from: ['setupH', 'pmsH'], members: ['trainerClass', 'name'] },
  StrBuf: { from: ['strbufC'], members: ['size', 'length', 'chars'] },
  PokeParty: { from: ['partyH', 'mailH', 'pmsH'], members: ['capacity', 'count', 'pkms'] },
  PlayerInfo: { from: ['playerInfoH'], members: ['name', 'gender'] },
  Config: { from: ['configH'], members: ['textSpeed', 'battleStyle'] },
  BtlFieldStatus: { from: ['fieldEventH'], members: [] },
  PartyPkm: { from: ['partyH', 'mailH', 'pmsH'], members: [] },
}

/** The functions whose string buffer the page writes a name into, each creating one. */
const BUFFER_MAKERS = ['TrainerBattleSetup_Create']

/** The music a regular trainer class battles to, which the park writes (plan E-6, decision 8). */
const TRAINER_TRACK = 'SEQ_BGM_VS_TRAINER'

/** The setup flag of a trainer battle that the player may lose without blacking out
 * (BtlSetup.flags); nothing writes it before #110. */
const NO_BLACKOUT = 'BTL_SETUP_FLAG_NO_BLACKOUT'

/** The address a call through a register takes: a Thumb function's with bit 0 set, an ARM
 * function's as it is. Throws on anything else, and on an address out of step with its set. */
export function callAddress(symbol: Bw2Symbol): number {
  const { name, kind, mode, address } = symbol
  if (kind !== 'function' || mode === undefined) {
    throw bw2Error(`${name} is no function of a known instruction set`)
  }
  const step = mode === 'thumb' ? 2 : 4
  if (address % step !== 0) throw bw2Error(`${name}'s address is out of step for ${mode} code`)
  return mode === 'thumb' ? address + 1 : address
}

function entryFunctions(arm9: readonly Bw2Symbol[]): Record<string, EntryFunction> {
  const picked = pickSymbols(arm9, ENTRY_FUNCTIONS)
  return Object.fromEntries(
    Object.values(picked).map((symbol) => [
      symbol.name,
      { call: callAddress(symbol), thumb: symbol.mode === 'thumb' },
    ]),
  )
}

function entryData(input: EntryInput, arm9: readonly Bw2Symbol[]): Record<string, Bw2Symbol> {
  const bootScreens = parseSymbols(input.bootScreensSymbols, BOOT_SCREENS_OVERLAY)
  const battle = parseSymbols(input.battleSymbols, input.battleOverlay)
  return {
    ...pickSymbols(arm9, ENTRY_DATA.arm9),
    ...pickSymbols(bootScreens, ENTRY_DATA.bootScreens),
    ...pickSymbols(battle, ENTRY_DATA.battle),
  }
}

/** The value of `#define name (<n>)` or `#define name <n>`, signed. */
function signedDefine(source: string, name: string): number {
  const match = new RegExp(`^\\s*#define\\s+${name}\\s+\\(\\s*(-?\\d+)\\s*\\)`, 'm').exec(source)
  return match?.[1] === undefined ? defineValue(source, name) : Number(match[1])
}

/** The overlay ID in `#define name OVERLAY_ID(<n>)`. */
function overlayDefine(source: string, name: string): number {
  const id = new RegExp(`^\\s*#define\\s+${name}\\s+OVERLAY_ID\\((\\d+)\\)`, 'm').exec(source)?.[1]
  if (id === undefined) throw bw2Error(`no #define ${name} OVERLAY_ID(n)`)
  return Number(id)
}

function named(values: Readonly<Record<string, number>>, name: string): number {
  const value = values[name]
  if (value === undefined) throw bw2Error(`no value for ${name}`)
  return value
}

/** Every trainer class by name, checked: the list holds the class the opponent keeps when the
 * avatar spells none. */
function trainerClasses(text: string): Record<string, number> {
  const classes = listConstants(text)
  named(classes, FALLBACK_CLASS)
  return classes
}

function entryConstants(input: EntryInput): Record<string, number> {
  const battle = overlayDefine(input.battleProcH, 'OVERLAY_BATTLE_MAIN')
  if (overlayName(battle) !== input.battleOverlay) {
    const given = input.battleOverlay
    throw bw2Error(`OVERLAY_BATTLE_MAIN names ${overlayName(battle)}, not ${given}`)
  }
  return {
    HEAPID_USER: named(enumAround(input.heapH, 'HEAPID_USER'), 'HEAPID_USER'),
    OVERLAY_BATTLE_MAIN: battle,
    OVERLAY_NONE: signedDefine(input.overlayH, 'OVERLAY_NONE'),
    SND_CHANNEL_MASK_ALL: defineValue(input.soundH, 'SND_CHANNEL_MASK_ALL'),
    CONFIG_TEXT_SPEED_FAST: named(
      enumAround(input.configH, 'CONFIG_TEXT_SPEED_FAST'),
      'CONFIG_TEXT_SPEED_FAST',
    ),
    CONFIG_BATTLE_STYLE_SET: named(
      enumAround(input.configH, 'CONFIG_BATTLE_STYLE_SET'),
      'CONFIG_BATTLE_STYLE_SET',
    ),
    CHAR_EOM: defineValue(input.printsysC, 'CHAR_EOM'),
    BTL_STYLE_SINGLE: defineValue(input.battleH, 'BTL_STYLE_SINGLE'),
    BTL_STYLE_DOUBLE: defineValue(input.battleH, 'BTL_STYLE_DOUBLE'),
    [TRAINER_TRACK]: named(listConstants(input.soundList), TRAINER_TRACK),
    [NO_BLACKOUT]: named(enumAround(input.setupH, NO_BLACKOUT), NO_BLACKOUT),
  }
}

/** The size the function `name` gives the string buffer it creates: the first argument of the
 * first `GFL_StrBufCreate(<n>, …)` in its body. */
function bufferSize(source: string, name: string): number {
  const body = new RegExp(`\\b${name}\\([^)]*\\)\\s*\\{([^}]*)\\}`).exec(source)?.[1] ?? ''
  const size = /\bGFL_StrBufCreate\(\s*(\d+)\s*,/.exec(body)?.[1]
  if (size === undefined) throw bw2Error(`${name} creates no string buffer of a literal size`)
  return Number(size)
}

function entryLayouts(input: EntryInput): Record<string, StructLayout> {
  return Object.fromEntries(
    Object.entries(LAYOUTS).map(([name, { from, members }]) => [
      name,
      checkedLayout(from.map((role) => input[role]).join('\n'), name, members),
    ]),
  )
}

/** The setup's per-client pointer arrays, which the park writes at each side's index. */
const SETUP_ARRAYS = ['party', 'playerInfo', 'trainers']

/** Each side's setup index, checked: every per-client array holds an element at it. */
function insideSetup(layouts: Record<string, StructLayout>, sides: Sides): Sides {
  for (const array of SETUP_ARRAYS) {
    const size = layouts.BtlSetup?.fields[array]?.size ?? 0
    const outside = (Object.keys(sides) as SetupSide[]).filter(
      (side) =>
        !Number.isInteger(sides[side]) || sides[side] < 0 || (sides[side] + 1) * WORD > size,
    )
    if (outside.length > 0) {
      const roles = outside.map((side) => `the ${side}'s`).join(', ')
      throw bw2Error(`BtlSetup ${array} ends before ${roles} element`)
    }
  }
  return sides
}

/** Everything the direct entry needs, checked: the battle overlay meets no boot overlay, GameInit
 * loads exactly the boot overlays whose link files were read, and each side's setup index lies
 * inside the setup's arrays. */
export function entryNumbers(input: EntryInput): EntryNumbers {
  const arm9 = parseSymbols(input.arm9Symbols, 'arm9')
  checkBootOverlays(gameInitOverlays(input.gameMainC), Object.keys(input.bootLinks))
  const bootOverlays = Object.fromEntries(
    Object.entries(input.bootLinks).map(([name, text]) => [name, linkSpan(text, name)]),
  )
  const battleOverlay = linkSpan(input.battleLink, input.battleOverlay)
  checkApart(input.battleOverlay, battleOverlay, bootOverlays)
  const layouts = entryLayouts(input)
  const classes = trainerClasses(input.trainerClasses)
  return {
    functions: entryFunctions(arm9),
    data: entryData(input, arm9),
    constants: entryConstants(input),
    trainerClasses: classes,
    trainerPictures: trainerPictures(input.trainerToolC, classes),
    backgrounds: backgroundNumbers(input.backgrounds),
    layouts,
    bufferSizes: Object.fromEntries(
      BUFFER_MAKERS.map((name) => [name, bufferSize(input.setupC, name)]),
    ),
    setupIndices: insideSetup(layouts, setupIndices(input.setupC)),
    battleOverlay,
    bootOverlays,
  }
}

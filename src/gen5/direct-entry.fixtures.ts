// An invented direct entry (#97) for the specs of its plan: every address, offset, size and
// constant here is made up for them. The functions, data, constants, structs and members carry
// pokebw2's names, since the plan looks them up by name, and the layouts hold only the members the
// plan reads, in an order of their own. scripts/gen5-fixtures-real.test.ts holds that no number
// here equals the one that build/gen5/bw2.json generates under the same name, and
// scripts/gen5-derived-real.test.ts holds the same of what the plan derives from them, such as a
// side's slot in the setup's arrays. The routine's build is ours, not pokebw2's.
import { BACKGROUNDS, MIX_GROUNDS, mixGround } from './background.ts'
import type { Bw2Symbol, EntryNumbers, StructLayout } from './bw2-numbers.ts'
import type { RoutineBuild } from './routine-order.ts'
import { ORDER_MEMBERS } from './routine-order.ts'
import { SCENERY_MEMBERS } from './scenery-order.ts'

const call = (address: number) => ({ call: address + 1, thumb: true })
const data = (name: string, address: number, module = 'arm9'): Bw2Symbol => ({
  name,
  kind: 'data',
  address,
  module,
})
const word = (offset: number) => ({ offset, size: 4 })
/** The invented spring, which a background takes when the set names no season, and winter. */
const SPRING = 11
const WINTER = 13
/** A background at the one invented terrain of a path. */
const background = (bgType: number, zoneId: number, season = SPRING) => ({
  bgType,
  terrain: 6,
  zoneId,
  season,
  alternateFieldVariant: false,
})
/** A background of the set at its invented terrain: a mix's goes by its ground, the rest's is the
 * path's. */
const terrainOf = (name: string) => {
  const ground = mixGround(name)
  return ground === undefined ? 6 : 0x0e + MIX_GROUNDS.indexOf(ground)
}
const layout = (size: number, fields: StructLayout['fields']): StructLayout => ({
  size,
  align: 8,
  fields,
})

export const ENTRY: EntryNumbers = {
  functions: {
    GCTX_ProcMgrQueueProc: call(0x02004000),
    GCTX_ProcMgrReplaceProc: call(0x02004100),
    GameData_Create: call(0x02004200),
    BtlSetup_Create: call(0x02004300),
    ResetBtlFieldStatus: call(0x02004400),
    BtlSetup_SetTrainer1v1Single: call(0x02004500),
    GFL_SndBGMPlay: call(0x02004600),
    GFL_BGSysEnableEngines: call(0x02004700),
  },
  data: {
    sGameProcManager: data('sGameProcManager', 0x02110000),
    EVENT_TITLE_FUNCS: data('EVENT_TITLE_FUNCS', 0x02080000),
    sBootScreensParam: data('sBootScreensParam', 0x02110010),
    BOOT_SCREENS_PROC_FUNCTIONS: data('BOOT_SCREENS_PROC_FUNCTIONS', 0x02200000, 'ov162'),
    BATTLE_PROC_FUNCTIONS: data('BATTLE_PROC_FUNCTIONS', 0x02300800, 'ov167'),
  },
  constants: {
    HEAPID_USER: 7,
    OVERLAY_BATTLE_MAIN: 99,
    OVERLAY_NONE: -3,
    SND_CHANNEL_MASK_ALL: 0x7fff,
    CONFIG_TEXT_SPEED_FAST: 3,
    CONFIG_BATTLE_STYLE_SET: 2,
    CHAR_EOM: 0xfffe,
    BTL_STYLE_SINGLE: 4,
    BTL_STYLE_DOUBLE: 6,
    SEQ_BGM_VS_TRAINER: 0x3a7,
  },
  layouts: {
    GameProcManager: layout(0x2c, {
      queued: word(0x08),
      nextFunctions: word(0x10),
      nextOverlayId: word(0x20),
      nextParam: word(0x24),
    }),
    BtlSetup: layout(0x100, {
      battleStyle: word(0x0c),
      'fieldSituation.bgm': { offset: 0x0a, size: 2 },
      'fieldSituation.env.bgType': { offset: 0x10, size: 2 },
      'fieldSituation.env.zoneId': { offset: 0x16, size: 2 },
      'fieldSituation.env.hour': { offset: 0x15, size: 1 },
      'fieldSituation.env.terrain': word(0x18),
      'fieldSituation.env.season': { offset: 0x14, size: 1 },
      alternateFieldVariant: { offset: 0x6c, size: 1, bit: 3, bits: 1 },
      party: { offset: 0x1c, size: 16 },
      playerInfo: { offset: 0x40, size: 16 },
      trainers: { offset: 0x50, size: 16 },
      gameData: word(0x64),
      config: word(0x68),
    }),
    BtlSetupTrainer: layout(0x30, { name: word(0x08), trainerClass: word(0x10) }),
    StrBuf: layout(16, {
      magic: word(0),
      length: { offset: 4, size: 2 },
      size: { offset: 6, size: 2 },
      chars: { offset: 10, size: 2 },
    }),
    PokeParty: layout(0x260, {
      count: word(0),
      capacity: word(8),
      pkms: { offset: 0x10, size: 0x1e0 },
      slotExists: { offset: 0x250, size: 1 },
    }),
    PlayerInfo: layout(0x24, { name: { offset: 0, size: 12 }, gender: { offset: 0x1a, size: 1 } }),
    Config: layout(6, {
      textSpeed: { offset: 0, size: 2, bit: 2, bits: 3 },
      battleStyle: { offset: 1, size: 1, bit: 3, bits: 2 },
    }),
    BtlFieldStatus: layout(0x0e, {}),
    PartyPkm: layout(0x60, {}),
  },
  // The classes by pokebw2's names in an order of their own, and twins told apart by a word of
  // digits, under an invented name.
  trainerClasses: {
    TRAINER_CLASS_SWIMMER_F: 0x05,
    TRAINER_CLASS_WATTSON: 0x0b,
    TRAINER_CLASS_CLERK_M_7: 0x12,
    TRAINER_CLASS_YOUNGSTER: 0x21,
    TRAINER_CLASS_LEADER_ELESA: 0x2a,
    TRAINER_CLASS_PKMN_BREEDER_M: 0x31,
    TRAINER_CLASS_CLERK_M_9: 0x13,
    TRAINER_CLASS_SWIMMER_M: 0x04,
    // Twins that draw one picture, and two classes of other words that end in one name (#232).
    TRAINER_CLASS_KITE_12: 0x16,
    TRAINER_CLASS_KITE_13: 0x17,
    TRAINER_CLASS_TEAM_ZORBLE_QUILL: 0x1b,
    TRAINER_CLASS_PKMN_TRAINER_QUILL_14: 0x1c,
    // Classes with no name of their own, under invented numbers: three pairs that draw a picture
    // of their own, a man before a woman, and one that draws a named class's picture.
    TRAINER_CLASS_PKMN_TRAINER_F_904: 0x57,
    TRAINER_CLASS_PKMN_TRAINER_M_901: 0x42,
    TRAINER_CLASS_PKMN_TRAINER_M_905: 0x63,
    TRAINER_CLASS_PKMN_TRAINER_F_902: 0x46,
    TRAINER_CLASS_PKMN_TRAINER_M_900: 0x3c,
    TRAINER_CLASS_PKMN_TRAINER_F_906: 0x68,
    TRAINER_CLASS_PKMN_TRAINER_M_903: 0x54,
  },
  // The picture each class draws, under invented names.
  trainerPictures: {
    TRAINER_CLASS_SWIMMER_F: 'TRAINER_SPRITE_REED',
    TRAINER_CLASS_WATTSON: 'TRAINER_SPRITE_LAMP',
    TRAINER_CLASS_CLERK_M_7: 'TRAINER_SPRITE_DESK',
    TRAINER_CLASS_YOUNGSTER: 'TRAINER_SPRITE_CAP',
    TRAINER_CLASS_LEADER_ELESA: 'TRAINER_SPRITE_STAGE',
    TRAINER_CLASS_PKMN_BREEDER_M: 'TRAINER_SPRITE_NEST',
    TRAINER_CLASS_CLERK_M_9: 'TRAINER_SPRITE_TILL',
    TRAINER_CLASS_SWIMMER_M: 'TRAINER_SPRITE_WAVE',
    TRAINER_CLASS_KITE_12: 'TRAINER_SPRITE_KITE',
    TRAINER_CLASS_KITE_13: 'TRAINER_SPRITE_KITE',
    TRAINER_CLASS_TEAM_ZORBLE_QUILL: 'TRAINER_SPRITE_QUILL',
    TRAINER_CLASS_PKMN_TRAINER_QUILL_14: 'TRAINER_SPRITE_QUILL',
    TRAINER_CLASS_PKMN_TRAINER_F_904: 'TRAINER_SPRITE_SECOND_F',
    TRAINER_CLASS_PKMN_TRAINER_M_901: 'TRAINER_SPRITE_FIRST_M',
    TRAINER_CLASS_PKMN_TRAINER_M_905: 'TRAINER_SPRITE_THIRD_M',
    TRAINER_CLASS_PKMN_TRAINER_F_902: 'TRAINER_SPRITE_FIRST_F',
    TRAINER_CLASS_PKMN_TRAINER_M_900: 'TRAINER_SPRITE_WAVE',
    TRAINER_CLASS_PKMN_TRAINER_F_906: 'TRAINER_SPRITE_THIRD_F',
    TRAINER_CLASS_PKMN_TRAINER_M_903: 'TRAINER_SPRITE_SECOND_M',
  },
  // Every background of the set, since the specs build replays whose IDs reach any of them; each
  // mix on an invented terrain of its ground, and the ten below with numbers of their own.
  backgrounds: {
    ...Object.fromEntries(
      BACKGROUNDS.map((name, at) => [
        name,
        { ...background(0x35 + at, 0x2f2 + at * 5), terrain: terrainOf(name) },
      ]),
    ),
    route_19: background(0x2e, 0x1c3),
    castelia_city: background(0x07, 0x0b5),
    lostlorn_forest: background(0x19, 0x262),
    clay_tunnel: background(0x31, 0x08a),
    giant_chasm: background(0x0d, 0x2f1),
    undella_bay: background(0x24, 0x14c),
    desert_resort: background(0x13, 0x0e9),
    pokemon_league_9: background(0x2a, 0x1d7),
    route_19_winter: background(0x2f, 0x1c3, WINTER),
    tournament_final: { ...background(0x09, 0x1e5), alternateFieldVariant: true },
  },
  bufferSizes: { TrainerBattleSetup_Create: 9 },
  // The two sides' elements of the setup's per-client arrays, the player's after the opponent's.
  setupIndices: { player: 1, opponent: 0 },
  battleOverlay: { start: 0x02300000, end: 0x02340000 },
  bootOverlays: { ov004: { start: 0x02280000, end: 0x02300000 } },
}

export const ROUTINE: RoutineBuild = {
  bytes: Array.from({ length: 0x24 }, (_, i) => (i * 7 + 1) % 256),
  size: 0x24,
  functions: { init: 0, main: 0x10, exit: 0x20 },
  order: [...ORDER_MEMBERS],
  compiler: 'an invented compiler',
  flags: [],
  sha256: '00'.repeat(32),
  scenery: {
    bytes: Array.from({ length: 0x2e }, (_, i) => (i * 5 + 3) % 256),
    size: 0x2e,
    run: 4,
    order: [...SCENERY_MEMBERS],
    sha256: '11'.repeat(32),
  },
}

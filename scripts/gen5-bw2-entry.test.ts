import { describe, expect, it } from 'vitest'

import type { Bw2Symbol } from '../src/gen5/bw2-numbers'
import { backgroundNumbers } from './gen5-bw2-backgrounds'
import { BACKGROUND_INPUT } from './gen5-bw2-backgrounds.fixtures'
import { callAddress, ENTRY_FUNCTIONS, entryNumbers } from './gen5-bw2-entry'
import { ENTRY_INPUT as INPUT, link } from './gen5-bw2-entry.fixtures'

// Every input here is written for the spec; none is copied from pokebw2, and every address,
// offset and value is invented. The reader's texts are in gen5-bw2-entry.fixtures.ts.

const fn = (address: number, mode?: 'thumb' | 'arm'): Bw2Symbol => ({
  name: 'Spin_Main',
  kind: 'function',
  address,
  size: 0x40,
  module: 'arm9',
  ...(mode === undefined ? {} : { mode }),
})

// Scene: the routine calls the game's functions through a register; a Thumb function needs its
// address with bit 0 set, an ARM one its plain address.
describe('callAddress', () => {
  it('sets the Thumb bit of a Thumb function and leaves an ARM one as it is', () => {
    expect(callAddress(fn(0x02001000, 'thumb'))).toBe(0x02001001)
    expect(callAddress(fn(0x02002000, 'arm'))).toBe(0x02002000)
  })

  it('throws on data, on a function with no instruction set, and on an address out of step', () => {
    expect(() => callAddress({ ...fn(0x02001000), kind: 'data' })).toThrow(/Spin_Main/)
    expect(() => callAddress(fn(0x02001000))).toThrow(/Spin_Main/)
    expect(() => callAddress(fn(0x02001001, 'thumb'))).toThrow(/Spin_Main/)
    expect(() => callAddress(fn(0x02002002, 'arm'))).toThrow(/Spin_Main/)
  })
})

// Scene: the direct entry's routine and the page take every number from the generated file.
describe('entryNumbers', () => {
  it('gives each function its call address, each data symbol, and the constants by name', () => {
    const entry = entryNumbers(INPUT)
    expect(Object.keys(entry.functions)).toEqual(ENTRY_FUNCTIONS)
    expect(ENTRY_FUNCTIONS).toContain('GFL_BGSysEnableEngines')
    expect(entry.functions[ENTRY_FUNCTIONS[0] ?? '']).toEqual({ call: 0x02004001, thumb: true })
    expect(entry.data.sGameProcManager?.address).toBe(0x02100000)
    expect(entry.data.sBootScreensParam?.address).toBe(0x02100010)
    expect(entry.data.BOOT_SCREENS_PROC_FUNCTIONS?.module).toBe('ov162')
    expect(entry.data.BATTLE_PROC_FUNCTIONS?.address).toBe(0x02190100)
    expect(entry.constants).toEqual({
      HEAPID_USER: 5,
      OVERLAY_BATTLE_MAIN: 101,
      OVERLAY_NONE: -3,
      SND_CHANNEL_MASK_ALL: 0xff,
      CONFIG_TEXT_SPEED_FAST: 3,
      CONFIG_BATTLE_STYLE_SET: 2,
      CHAR_EOM: 0xfffe,
      BTL_STYLE_SINGLE: 4,
      BTL_STYLE_DOUBLE: 9,
      SEQ_BGM_VS_TRAINER: 101,
      BTL_SETUP_FLAG_NO_BLACKOUT: 0x20,
    })
  })

  // Scene: the far trainer takes the class its avatar spells (#143); the Youngster when it spells
  // none, so the list must hold him.
  it('gives the trainer classes by name, the whole list', () => {
    const { trainerClasses } = entryNumbers(INPUT)
    expect(Object.entries(trainerClasses).slice(0, 3)).toEqual([
      ['TRAINER_CLASS_HIKER', 0],
      ['TRAINER_CLASS_YOUNGSTER', 1],
      ['TRAINER_CLASS_PKMN_TRAINER_M_901', 2],
    ])
    expect(Object.keys(trainerClasses)).toHaveLength(8)
    expect(Object.keys(entryNumbers(INPUT).constants)).not.toContain('TRAINER_CLASS_YOUNGSTER')
  })

  it('throws by name on a list of classes without the Youngster', () => {
    const trainerClasses = INPUT.trainerClasses.replace('_YOUNGSTER', '_ZORBLE')
    expect(() => entryNumbers({ ...INPUT, trainerClasses })).toThrow(/TRAINER_CLASS_YOUNGSTER/)
  })

  // Scene: the far trainer's class is picked by its picture too (#232).
  it("gives each class's picture by name, from the table of the trainers' code", () => {
    const { trainerClasses, trainerPictures } = entryNumbers(INPUT)
    expect(Object.keys(trainerPictures)).toEqual(Object.keys(trainerClasses))
    expect(trainerPictures.TRAINER_CLASS_HIKER).toBe('TRAINER_SPRITE_HIKER')
  })

  it('throws on a class the table of pictures lacks, and on a row that names no class', () => {
    const without = INPUT.trainerToolC.replace(/ *\[TRAINER_CLASS_HIKER\].*\n/, '')
    expect(() => entryNumbers({ ...INPUT, trainerToolC: without })).toThrow(
      'the table of pictures and the list of trainer classes differ',
    )
    const stray = INPUT.trainerToolC.replace('[TRAINER_CLASS_HIKER]', '[TRAINER_CLASS_ZORBLE]')
    expect(() => entryNumbers({ ...INPUT, trainerToolC: stray })).toThrow(
      'the table of pictures and the list of trainer classes differ',
    )
    const trainerToolC = INPUT.trainerToolC.replace('TRAINER_CLASS_RESOURCES', 'SPIN_RESOURCES')
    expect(() => entryNumbers({ ...INPUT, trainerToolC })).toThrow('no TRAINER_CLASS_RESOURCES')
  })

  // Scene: the ties name a pair by its place, so a new or a lost pair stops the generator.
  it('throws when the unnamed classes with a picture of their own make no three pairs', () => {
    const shared = INPUT.trainerToolC.replace(
      'TRAINER_SPRITE_PKMN_TRAINER_M_901',
      'TRAINER_SPRITE_HIKER',
    )
    expect(() => entryNumbers({ ...INPUT, trainerToolC: shared })).toThrow('make no three pairs')
  })

  // Scene: the park writes a replay's background from the entry's numbers (#144).
  it("gives the backgrounds of the set and lays out the setup's field environment", () => {
    const entry = entryNumbers(INPUT)
    expect(entry.backgrounds).toEqual(backgroundNumbers(BACKGROUND_INPUT))
    const env = ['bgType', 'terrain', 'zoneId', 'season', 'hour'].map(
      (member) => `fieldSituation.env.${member}`,
    )
    for (const path of env) expect(entry.layouts.BtlSetup?.fields[path]).toBeDefined()
    expect(entry.layouts.BtlSetup?.fields['fieldSituation.env.terrain']).toEqual({
      offset: 20,
      size: 4,
    })
    const setupH = INPUT.setupH.replace(/BtlFieldEnv env;/, '')
    expect(() => entryNumbers({ ...INPUT, setupH })).toThrow(`BtlSetup lacks ${env.join(', ')}`)
  })

  // Scene: the tournament's final shows its backdrop's other variant (#161).
  it("lays out the setup's flag of the backdrop's other variant, and throws by name without it", () => {
    expect(entryNumbers(INPUT).layouts.BtlSetup?.fields.alternateFieldVariant).toMatchObject({
      bit: 3,
      bits: 1,
    })
    const setupH = INPUT.setupH.replace('u8 alternateFieldVariant', 'u8 kite')
    expect(() => entryNumbers({ ...INPUT, setupH })).toThrow('BtlSetup lacks alternateFieldVariant')
  })

  it("gives the size TrainerBattleSetup_Create makes the trainer's name buffer", () => {
    expect(entryNumbers(INPUT).bufferSizes).toEqual({ TrainerBattleSetup_Create: 12 })
    const setupC = INPUT.setupC.replace('GFL_StrBufCreate(12', 'GFL_StrBufCreate(size')
    expect(() => entryNumbers({ ...INPUT, setupC })).toThrow(/TrainerBattleSetup_Create/)
  })

  // Scene: the park writes the player's party and name and the trainer's at their own elements.
  it("gives each side's element of the setup's per-client arrays", () => {
    expect(entryNumbers(INPUT).setupIndices).toEqual({ player: 3, opponent: 2 })
  })

  // Scene: the park writes through each side's element; one past an array writes another member.
  it("refuses a side's index that lies outside one of the setup's per-client arrays", () => {
    const short = (array: string, to: string) => ({
      ...INPUT,
      setupH: INPUT.setupH.replace(`*${array}[5]`, `*${array}[${to}]`),
    })
    expect(() => entryNumbers(short('party', '3'))).toThrow(/BtlSetup party.*the player's/)
    expect(() => entryNumbers(short('trainers', '2'))).toThrow(
      /BtlSetup trainers.*the player's, the opponent's/,
    )
    expect(() => entryNumbers(short('playerInfo', '4'))).not.toThrow()
  })

  it('lays out the structs the page writes, nested and 64-bit members as the compiler does', () => {
    const { layouts } = entryNumbers(INPUT)
    expect(Object.keys(layouts)).toEqual([
      'GameProcManager',
      'BtlSetup',
      'BtlSetupTrainer',
      'StrBuf',
      'PokeParty',
      'PlayerInfo',
      'Config',
      'BtlFieldStatus',
      'PartyPkm',
    ])
    expect(layouts.GameProcManager?.fields.nextParam).toEqual({ offset: 4, size: 4 })
    expect(layouts.BtlSetup?.fields['fieldSituation.bgm']).toEqual({ offset: 6, size: 2 })
    expect(layouts.BtlSetup?.fields.party).toEqual({ offset: 0x20, size: 0x14 })
    expect(layouts.BtlSetup?.fields.rand).toEqual({ offset: 0x64, size: 0x10 })
    expect(layouts.BtlSetup?.size).toBe(0x74)
    expect(layouts.BtlSetupTrainer?.size).toBe(0x0c)
    expect(layouts.PokeParty?.fields.pkms).toEqual({ offset: 12, size: 0x40 })
    expect(layouts.PartyPkm?.size).toBe(0x10)
  })

  it("lays out the options' text speed and battle style as bit-fields", () => {
    const fields = entryNumbers(INPUT).layouts.Config?.fields
    expect(fields?.textSpeed).toEqual({ offset: 0, size: 1, bit: 3, bits: 2 })
    expect(fields?.battleStyle).toEqual({ offset: 1, size: 1, bit: 1, bits: 2 })
  })

  // Scene: the park sets a flag of the setup, a member of a width of its own in a padding byte.
  it("lays out the setup's flags member", () => {
    expect(entryNumbers(INPUT).layouts.BtlSetup?.fields.flags).toEqual({ offset: 1, size: 1 })
  })

  it('spans the battle overlay and the boot overlays from their link files', () => {
    const entry = entryNumbers(INPUT)
    expect(entry.battleOverlay).toEqual({ start: 0x02190000, end: 0x02190600 })
    expect(entry.bootOverlays).toEqual({
      ov004: { start: 0x02180000, end: 0x02190000 },
      ov031: { start: 0x021a0000, end: 0x021a0800 },
    })
  })

  it('throws on a member the entry needs that a struct lacks', () => {
    const setupH = INPUT.setupH.replace('Config *config;', '')
    expect(() => entryNumbers({ ...INPUT, setupH })).toThrow(/BtlSetup.*config/)
    const flagless = INPUT.setupH.replace('u8 flags;', '')
    expect(() => entryNumbers({ ...INPUT, setupH: flagless })).toThrow(/BtlSetup.*flags/)
  })

  it('throws when the battle overlay meets a boot overlay, naming both', () => {
    const bootLinks = { ...INPUT.bootLinks, ov031: link(0x021905f0, 0x021a0800) }
    expect(() => entryNumbers({ ...INPUT, bootLinks })).toThrow(/ov101.*ov031/)
  })

  it("throws when GameInit's loads and the boot link files differ", () => {
    const bootLinks = { ov004: link(0x02180000, 0x02190000) }
    expect(() => entryNumbers({ ...INPUT, bootLinks })).toThrow(/ov031/)
  })

  it('throws when the battle overlay of the define is not the one whose files it was given', () => {
    expect(() => entryNumbers({ ...INPUT, battleOverlay: 'ov102' })).toThrow(/ov101.*ov102/)
  })
})

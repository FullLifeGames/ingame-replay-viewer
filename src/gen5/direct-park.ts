// Part 2 of the direct battle start (#97, D9 to D13): the routine waits at the park with the
// battle's setup built (direct-takeover.ts). The page writes both sides through the setup's
// pointers, then the go, last; the routine hands over to the battle proc, and from the battle's
// start the page presses A through the opening to the action menu (battle-entry.ts). Both parties
// come in sealed (direct-party.ts), the battle's style by name, and the music word takes the
// regular trainer's track (plan E-6, decisions 4, 5 and 8). Pure: the numbers come in from
// build/gen5/bw2.json.
import { battleEntry, type EntryLimits, type EntryPace } from './battle-entry.ts'
import { BACKGROUND_HOUR, backgroundValues } from './background.ts'
import { bitsWrite } from './bits-write.ts'
import type { EntryNumbers } from './bw2-numbers.ts'
import { partyChecks, partyCounts, type PartySides, partyWrites } from './direct-party.ts'
import { checkNow, stageRef, type Takeover } from './direct-takeover.ts'
import { entryConstant, entryField } from './entry-field.ts'
import { type NameRoom, type StringBuffer, stringWrites } from './game-string.ts'
import { mark, type MacroStep } from './macro.ts'
import type { RamCheck, RamRef } from './ram-check.ts'
import { littleEndian, type MemoryWrite } from './ram-write.ts'
import { blockAddress, type RoutineLayout } from './routine-layout.ts'
import { ROUTINE_STAGES } from './routine-order.ts'
import { behindSetup, type SetupChain, type SetupSide, slot, width, WORD } from './setup-chain.ts'
import { trainerClassValue } from './trainer-class.ts'

/** The names the page writes for the two sides. */
export interface ParkNames {
  player: string
  opponent: string
}

/** What the park writes: the names, each side's sealed Pokémon, the battle's style, the far
 * trainer's class by name (#143) and the background by name (#144). */
export interface ParkSides {
  names: ParkNames
  parties: PartySides
  style: 'single' | 'double'
  opponentClass: string
  background: string
}

/** The plan's steps, the log lines of any name it cut, and the values it logs. */
export interface Park {
  steps: MacroStep[]
  notes: string[]
  watch: RamRef[]
}

/** The music a regular trainer class battles to (docs/gen5-save.md). */
const TRAINER_TRACK = 'SEQ_BGM_VS_TRAINER'

/** Frames from the go to gone: the routine's main runs in the next update. E-5's runs measured 11. */
const GONE_LIMIT = 30

/** Frames from gone to the battle's adapter (the battle overlay's load and the battle proc's
 * init), and from there through the opening to the action menu. E-5's runs of a single measured
 * 27 and 652, and a double's opening took past 1000 (#167). Each ability a lead announces on
 * entry adds to the opening: Sand Stream alone took it to 956, and with Intimidate and Sand Stream
 * it outran 1000. The estimate is about 200 to 300 frames per announced ability, and a double's
 * four leads can announce four; 4000 is a margin over that. The second limit only decides when a
 * dead entry is named, since an entry that works ends at its menu, so both styles take the same
 * wide one. */
const LIMITS: EntryLimits = { start: 120, battle: 4000 }

/** A on a quick beat through the opening, with a frame every 30 frames on the way to the adapter
 * and through the opening, whose intro shows the written names. */
const PACE: EntryPace = { markEvery: 30, every: 4, throughOpening: true, openingMarkEvery: 30 }

/** A member of the opponent's name, the StrBuf behind the opponent's element of trainers. */
function opponentStrBuf(entry: EntryNumbers, layout: RoutineLayout, member: string): SetupChain {
  const trainer = slot(entry, 'trainers', 'opponent')
  const name = entryField(entry, 'BtlSetupTrainer', 'name').offset
  return behindSetup(layout, [trainer, name, entryField(entry, 'StrBuf', member).offset])
}

/** The rooms of both trainers' names: the opponent's StrBuf holds the size its setup function
 * gives, the player's PlayerInfo a plain array of characters. The one rule for the writes and for
 * the replay's list of cut names. */
export function trainerNameRooms(entry: EntryNumbers): Record<keyof ParkNames, NameRoom> {
  const charWidth = entryField(entry, 'StrBuf', 'chars').size
  const room = entry.bufferSizes.TrainerBattleSetup_Create
  if (room === undefined) throw new Error("the entry gives no size of the trainer's name buffer")
  const name = entryField(entry, 'PlayerInfo', 'name')
  return {
    opponent: { field: 'opponent.name', room, charWidth },
    player: { field: 'player.name', room: name.size / charWidth, charWidth },
  }
}

/** The opponent's name in the StrBuf of the opponent's element of trainers, which the battle's
 * intro prints. */
function opponentName(entry: EntryNumbers, layout: RoutineLayout): StringBuffer {
  const strbuf = (member: string) => opponentStrBuf(entry, layout, member)
  const length = entryField(entry, 'StrBuf', 'length')
  return {
    ...trainerNameRooms(entry).opponent,
    chars: strbuf('chars'),
    length: { ...strbuf('length'), width: length.size },
  }
}

/** The player's name in the PlayerInfo of the player's element of playerInfo, a plain array of characters. */
function playerName(entry: EntryNumbers, layout: RoutineLayout): StringBuffer {
  const name = entryField(entry, 'PlayerInfo', 'name')
  const hops = [slot(entry, 'playerInfo', 'player'), name.offset]
  return { ...trainerNameRooms(entry).player, chars: behindSetup(layout, hops) }
}

/** A member of the setup itself, with the value the park writes there and reads back. */
function setupWord(entry: EntryNumbers, layout: RoutineLayout, member: string, value: number) {
  const field = entryField(entry, 'BtlSetup', member)
  return { member, chain: behindSetup(layout, [field.offset]), width: width(field, member), value }
}

/** The background `name` in the env the battle's view copies after the go: its row of the
 * background table, its terrain, the zone whose light a lit background takes, its season, and the
 * hour of that light. Every background writes a season, or a seasonal row would show the one of
 * the game's clock. Throws by name on a background the numbers lack. */
function backgroundWords(entry: EntryNumbers, layout: RoutineLayout, name: string) {
  const { bgType, terrain, zoneId, season } = backgroundValues(entry.backgrounds, name)
  const env = (member: string, value: number) =>
    setupWord(entry, layout, `fieldSituation.env.${member}`, value)
  return [
    env('bgType', bgType),
    env('terrain', terrain),
    env('zoneId', zoneId),
    env('season', season),
    env('hour', BACKGROUND_HOUR),
  ]
}

/** The setup's flag for the other variant of the backdrop, which the tournament's final shows
 * (#161): set or cleared under its mask, so the byte's other flags stay. */
function variantFlag(entry: EntryNumbers, layout: RoutineLayout, sides: ParkSides) {
  const member = 'alternateFieldVariant'
  const { alternateFieldVariant } = backgroundValues(entry.backgrounds, sides.background)
  const field = entryField(entry, 'BtlSetup', member)
  const value = Number(alternateFieldVariant)
  return bitsWrite(member, behindSetup(layout, [field.offset]), field, value)
}

/** The battle's style by name, the regular trainer's track and the background's env: members of the
 * setup itself, each with the value the park writes. */
function setupWords(entry: EntryNumbers, layout: RoutineLayout, sides: ParkSides) {
  const constant = (member: string, name: string) =>
    setupWord(entry, layout, member, entryConstant(entry, name))
  return [
    constant('battleStyle', sides.style === 'double' ? 'BTL_STYLE_DOUBLE' : 'BTL_STYLE_SINGLE'),
    constant('fieldSituation.bgm', TRAINER_TRACK),
    ...backgroundWords(entry, layout, sides.background),
  ]
}

/** The opponent's trainerClass in its element of trainers, and the number of the class the sides
 * name, which picks the far trainer's sprite and the class word of the battle's lines. Throws by
 * name on a class the numbers lack. */
function opponentClass(entry: EntryNumbers, layout: RoutineLayout, sides: ParkSides) {
  const field = entryField(entry, 'BtlSetupTrainer', 'trainerClass')
  const chain = behindSetup(layout, [slot(entry, 'trainers', 'opponent'), field.offset])
  const value = trainerClassValue(entry.trainerClasses, sides.opponentClass)
  return { chain, width: width(field, 'trainerClass'), value }
}

/** A bit-field of the player's options, the Config the setup points at, set to the value of the
 * constant `name`. */
function configWrite(entry: EntryNumbers, layout: RoutineLayout, member: string, name: string) {
  const field = entryField(entry, 'Config', member)
  const chain = behindSetup(layout, [entryField(entry, 'BtlSetup', 'config').offset, field.offset])
  return bitsWrite(`config.${member}`, chain, field, entryConstant(entry, name))
}

/** The options' battle style set to Set (#178): in Shift style the game asks the player to switch
 * after a foe faints, a choice Showdown does not offer. A replay never reaches that question, so
 * every run writes it. */
function setStyle(entry: EntryNumbers, layout: RoutineLayout) {
  return configWrite(entry, layout, 'battleStyle', 'CONFIG_BATTLE_STYLE_SET')
}

/** Every write of the park, the go apart; and the log lines of the names it cut. */
function parkWrites(entry: EntryNumbers, layout: RoutineLayout, sides: ParkSides) {
  const { names } = sides
  const terminator = entryConstant(entry, 'CHAR_EOM')
  const opponent = stringWrites(names.opponent, opponentName(entry, layout), terminator)
  const player = stringWrites(names.player, playerName(entry, layout), terminator)
  const trainerClass = opponentClass(entry, layout, sides)
  const writes: MemoryWrite[] = [
    ...opponent.writes,
    {
      kind: 'bytes',
      field: 'opponent.trainerClass',
      ...trainerClass.chain,
      bytes: littleEndian(trainerClass.value, trainerClass.width, 'trainerClass'),
    },
    ...player.writes,
    configWrite(entry, layout, 'textSpeed', 'CONFIG_TEXT_SPEED_FAST'),
    setStyle(entry, layout),
    ...setupWords(entry, layout, sides).map(
      ({ member, chain, width: size, value }): MemoryWrite => ({
        kind: 'bytes',
        field: member,
        ...chain,
        bytes: littleEndian(value, size, member),
      }),
    ),
    variantFlag(entry, layout, sides),
    ...partyWrites(entry, layout, sides.parties),
  ]
  const notes = [opponent.cut, player.cut].filter((note) => note !== undefined)
  return { writes, notes }
}

/** The readings of the log: the setup the routine built and both sides' party pointers in it,
 * which the park writes the parties behind (#97: the setup's own parties, not the game's). */
function setupWatch(entry: EntryNumbers, layout: RoutineLayout): RamRef[] {
  const pointer = (name: string, side: SetupSide): RamRef => ({
    name,
    ...behindSetup(layout, [slot(entry, 'party', side)]),
    width: WORD,
  })
  return [
    { name: 'setup', address: blockAddress(layout, 'setup'), width: WORD },
    pointer('player.party', 'player'),
    pointer('opponent.party', 'opponent'),
  ]
}

/** What must hold before the page writes: the setup built, the opponent's name buffer of the size
 * the plan cut the name to, both parties of a full party's room and none in the opponent's. */
function parkChecks(entry: EntryNumbers, layout: RoutineLayout): RamCheck[] {
  const size = entryField(entry, 'StrBuf', 'size')
  const name = opponentName(entry, layout)
  return [
    { name: 'setup', address: blockAddress(layout, 'setup'), width: WORD, mainRamPointer: true },
    {
      name: 'opponent.name size',
      ...opponentStrBuf(entry, layout, 'size'),
      width: width(size, 'StrBuf.size'),
      oneOf: [name.room],
    },
    ...partyChecks(entry, layout),
  ]
}

/** What the park wrote, read back in the frame after the write: the far trainer's class, the
 * style, the music, the background, the options' Set style and both counts. */
function writtenChecks(entry: EntryNumbers, layout: RoutineLayout, sides: ParkSides): RamCheck[] {
  const trainerClass = opponentClass(entry, layout, sides)
  const classCheck: RamCheck = {
    name: 'opponent.trainerClass',
    ...trainerClass.chain,
    width: trainerClass.width,
    oneOf: [trainerClass.value],
  }
  const words = setupWords(entry, layout, sides).map(({ member, chain, width: size, value }) => ({
    name: member,
    ...chain,
    width: size,
    oneOf: [value],
  }))
  const bits = [setStyle(entry, layout), variantFlag(entry, layout, sides)].map(
    ({ field: name, address, hops, mask, value }): RamCheck => ({
      name,
      address,
      hops,
      width: 1,
      mask,
      oneOf: [value],
    }),
  )
  return [classCheck, ...words, ...bits, ...partyCounts(entry, layout, sides.parties)]
}

/** Part 2 from the park: the checks, the park's writes and their read-back, the routine's region
 * checked again in the frame before the go, the go, the wait for gone, then the battle's entry
 * through the opening. No write follows the go: the battle loads over the routine. */
export function park(
  entry: EntryNumbers,
  routine: Pick<Takeover, 'layout' | 'region'>,
  sides: ParkSides,
  battleChecks: readonly RamCheck[],
): Park {
  const { layout } = routine
  const { writes, notes } = parkWrites(entry, layout, sides)
  const go = blockAddress(layout, 'go')
  const stage = stageRef(layout)
  const steps: MacroStep[] = [
    checkNow('park-check', parkChecks(entry, layout)),
    { kind: 'write', name: 'park', writes },
    checkNow('park-written', writtenChecks(entry, layout, sides)),
    checkNow('go-region', routine.region),
    {
      kind: 'write',
      name: 'go',
      writes: [{ kind: 'bytes', field: 'go', address: go, bytes: littleEndian(1, WORD, 'go') }],
    },
    {
      kind: 'until',
      name: 'gone',
      checks: [{ ...stage, oneOf: [ROUTINE_STAGES.gone] }],
      holdFor: 1,
      limit: GONE_LIMIT,
    },
    mark('gone'),
    ...battleEntry(battleChecks, LIMITS, PACE),
  ]
  return { steps, notes, watch: [stage, ...setupWatch(entry, layout)] }
}

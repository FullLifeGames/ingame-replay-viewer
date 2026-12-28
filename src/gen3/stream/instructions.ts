// The instruction stream as a model (plan §2): the team tables and the instructions, with text in
// Unicode and our enums by name. LAYOUT gives each op's operands in byte order; encode.ts and
// decode.ts read it, so an operand's place lives here alone. The bounds of the expansion's numbers
// come from counts.json, which the generator reads from the pinned tree.
import type { Side } from '../../script/types'
import counts from '../tables/counts.json'
import type { ChooseOperands } from './choose'
import type { Kind } from './fields'
import type { MonOperands } from './mon'
import type { SetOperands } from './set'
import {
  ANIM,
  ARROWS,
  type BACKGROUND,
  EFFECTIVENESS,
  FORM_LOOK,
  type BattlerPosition,
  type BattleType,
  GENDER,
  MON,
  OUTCOME,
  PAUSE,
  POSITION,
  STAT,
  STATUS,
  TERRAIN,
  TRAINER,
  VOLATILE,
  WAIT,
  WEATHER,
  type Op,
} from './format'

type Gender = keyof typeof GENDER
type Outcome = keyof typeof OUTCOME
export type Status = keyof typeof STATUS
export type Weather = keyof typeof WEATHER
export type Terrain = keyof typeof TERRAIN
type Stat = keyof typeof STAT
type Arrows = keyof typeof ARROWS
type Effectiveness = keyof typeof EFFECTIVENESS
export type Volatile = keyof typeof VOLATILE
export type Anim = keyof typeof ANIM
export type Wait = keyof typeof WAIT
type FormLook = keyof typeof FORM_LOOK
export type Background = keyof typeof BACKGROUND

interface OnSide {
  /** The battler's position; in a single, its side. */
  readonly side: BattlerPosition
}

interface InParty extends OnSide {
  /** The mon's index in its side's party, `PokemonRef.index`. */
  readonly slot: number
}

interface Entering extends InParty {
  readonly hp: number
  readonly status: Status
}

/** Each op's operands; species, moves, abilities and items are the expansion's numbers. */
interface Operands {
  end: { readonly outcome: Outcome }
  turn: { readonly number: number }
  print: { readonly text: string }
  /** INTRO has no operands. */
  intro: unknown
  sendOut: Entering
  withdraw: OnSide
  switchIn: Entering
  /**
   * `animTurn` is the turn the move's animation reads (the engine's `gAnimMoveTurn`): an odd one
   * picks the second animation of a move that has two.
   */
  move: {
    readonly user: BattlerPosition
    readonly target: BattlerPosition
    readonly move: number
    readonly animTurn: number
  }
  hit: OnSide & { readonly effectiveness: Effectiveness }
  hp: OnSide & { readonly hp: number }
  faint: OnSide
  status: InParty & { readonly status: Status }
  stat: OnSide & { readonly stat: Stat; readonly stages: number; readonly arrows: Arrows }
  anim: OnSide & { readonly anim: Anim }
  weather: { readonly weather: Weather }
  volatile: OnSide & { readonly volatile: Volatile; readonly on: boolean }
  ability: OnSide & { readonly ability: number; readonly show: boolean }
  item: InParty & { readonly item: number }
  /**
   * The pop-up of the side's held item as it takes effect. `flush` empties the text box first, as
   * most scripts do; a Gem's pop-up opens over the line that stands (#228).
   */
  itemPopUp: OnSide & { readonly item: number; readonly flush: boolean }
  /** The end-of-turn animation of the move that traps the side's mon. */
  trapTurn: OnSide & { readonly move: number }
  /** The text box emptied, as a battle script's `flushtextbox`; no operands. */
  flushTextBox: unknown
  /**
   * The side's mon takes the form of `species` with the `look` the game shows. A form that is not
   * `lasting` (Castform's Forecast) goes when the mon leaves the field; a lasting one (Mimikyu's
   * busted disguise, Ash-Greninja, Palafin's Hero form) stays with its party slot (#171).
   */
  formChange: OnSide & {
    readonly species: number
    readonly look: FormLook
    readonly lasting: boolean
  }
  /**
   * The side's mon shown again with no animation, as the game shows a Fly, Dig, Dive or Bounce
   * user whose hit turn plays no move animation (the controller's sprite invisibility command).
   */
  showMon: OnSide
  /** The side's mon Terastallizes into `teraType`, the game's `TYPE_*`, until the battle ends. */
  tera: OnSide & { readonly teraType: number }
  /** The type, the game's `TYPE_*`, that the next MOVE's animation reads for its look. */
  moveType: { readonly type: number }
  /**
   * The side's mon Mega Evolves into `species`; the form and the mark stay with its party slot.
   */
  megaEvolve: OnSide & { readonly species: number }
  /**
   * The side's mon gathers its Z-Power: Z-Move as its gimmick and the activation; the Z-Move's
   * MOVE ends the gimmick, or TURN when no MOVE played.
   */
  zPower: OnSide
  /**
   * A battle script's pause (`pause B_WAIT_TIME_*`) before the next op, and `lead` frames more:
   * the commands the script runs between its pause and its pop-up, less one (#172).
   */
  pause: { readonly wait: Wait; readonly lead: number }
  /**
   * The side's mon Dynamaxes: Dynamax as its party slot's gimmick, the return and switch-in, the
   * mark and the growth.
   */
  dynamax: OnSide
  /** The side's mon's Dynamax ends: no gimmick, "Lv" back and the form change animation. */
  dynamaxEnd: OnSide
  /** The next `count` ops, all HIT or all HP, at the same time: a spread move's targets. */
  together: { readonly count: number }
  /** The real mon behind a disguise takes the position from its party slot, in place (#146). */
  illusionOff: InParty
  /**
   * The wait after the text of the PRINT right after it, in place of B_WAIT_TIME_LONG: what the
   * line's battle script waits after it (#146).
   */
  printWait: { readonly wait: Wait }
  /** The terrain whose background the game keeps and fades to (#146). */
  terrain: { readonly terrain: Terrain }
  /** The near left battler's menu opens for the player (#191); `choose.ts` holds its codec. */
  choose: ChooseOperands
  /**
   * The party slot's new maximum HP and its HP (#218), for the Pokémon on the field and for one on
   * the bench. It draws nothing: the op after it shows both, such as a DYNAMAX.
   */
  maxHp: InParty & { readonly maxHp: number; readonly hp: number }
  /**
   * The party slot holds this Pokémon (#258), from a live stream's page: a foe the game has not
   * had yet, or one that shows another record than the table's. `mon.ts` holds its codec.
   */
  mon: MonOperands
  /**
   * The near Pokémon that the next op brings in shows the Pokémon of `slot`, as the game's own
   * Illusion does (#258).
   */
  disguise: InParty
  /** The stats and moves of a party slot (#258), which its menus show; `set.ts` holds its codec. */
  set: SetOperands
  /**
   * The end of a live part that opens no menu (#265), such as the lines up to a foe's faint while
   * the foe picks; no operands.
   */
  partEnd: unknown
}

export type Instruction = { [K in Op]: { readonly op: K } & Operands[K] }[Op]

export interface StreamTrainer {
  readonly name: string
  /** The expansion's `enum TrainerPicID`. */
  readonly trainerPic: number
  readonly teamSize: number
  readonly revealed: number
}

export interface StreamMon {
  readonly species: number
  /** The battle log's HP scale, until a MAX_HP. */
  readonly maxHp: number
  readonly level: number
  readonly gender: Gender
  readonly shiny: boolean
  readonly nickname: string
  /** A Dynamax of it is a Gigantamax; absent, it is none. */
  readonly gigantamax?: boolean
}

/** A party table: six slots, `null` where the slot is empty. */
export type Party = readonly (StreamMon | null)[]

export interface Stream {
  readonly battleType: BattleType
  /** A live stream (`STREAM_FLAG.live`): it may end with CHOOSE or PART_END and wait for its next
   * part. */
  readonly live?: boolean
  /** The near healthbox prints its HP numbers (`STREAM_FLAG.hpNumbers`). */
  readonly hpNumbers?: boolean
  /** Where the battle plays; absent, the Battle Frontier. */
  readonly background?: Background
  readonly trainers: Readonly<Record<Side, StreamTrainer>>
  readonly parties: Readonly<Record<Side, Party>>
  readonly instructions: readonly Instruction[]
}

/** The ops whose operands LAYOUT gives; PRINT, CHOOSE, MON and SET have codecs of their own. */
export type FixedOp = Exclude<Op, 'print' | 'choose' | 'mon' | 'set'>

export type Fields<T> = readonly (readonly [name: keyof T & string, kind: Kind])[]

/** A battler's position; `order.ts` refuses a right one in a single. */
const side = { enum: POSITION } as const

/**
 * MOVE's target: a position as `side` is, which may also be one whose battler fainted or left and
 * that has had no battler since (rule 4, #146). `order.ts` tells it from `side` by identity.
 */
export const TARGET = { enum: POSITION } as const
const status = { enum: STATUS } as const

/** A number of the expansion below its count; the ROM's validator refuses any other. */
export const below = (count: number, min = 0) => ({ bytes: 2, min, max: count - 1 }) as const

/** A species of the expansion; 0 is SPECIES_NONE, no mon. */
const species = below(counts.NUM_SPECIES, 1)

/** A type of the game; 0 is TYPE_NONE, no type. */
export const TYPE_KIND = { bytes: 1, min: 1, max: counts.NUMBER_OF_MON_TYPES - 1 } as const

/** A max HP the health bar can draw, in a party table or in a MAX_HP. */
const maxHp = below(MON.maxHpLimit, 1)

/** The operands of each op of FixedOp, in byte order. */
export const LAYOUT: { readonly [K in FixedOp]: Fields<Operands[K]> } = {
  end: [['outcome', { enum: OUTCOME }]],
  turn: [['number', 'u16']],
  intro: [],
  sendOut: [
    ['side', side],
    ['slot', 'slot'],
    ['hp', 'u16'],
    ['status', status],
  ],
  withdraw: [['side', side]],
  switchIn: [
    ['side', side],
    ['slot', 'slot'],
    ['hp', 'u16'],
    ['status', status],
  ],
  move: [
    ['user', side],
    ['target', TARGET],
    ['move', below(counts.MOVES_COUNT_ALL)],
    ['animTurn', 'u8'],
  ],
  hit: [
    ['side', side],
    ['effectiveness', { enum: EFFECTIVENESS }],
  ],
  hp: [
    ['side', side],
    ['hp', 'u16'],
  ],
  faint: [['side', side]],
  status: [
    ['side', side],
    ['slot', 'slot'],
    ['status', status],
  ],
  stat: [
    ['side', side],
    ['stat', { enum: STAT }],
    ['stages', 's8'],
    ['arrows', { enum: ARROWS }],
  ],
  anim: [
    ['side', side],
    ['anim', { enum: ANIM }],
  ],
  weather: [['weather', { enum: WEATHER }]],
  volatile: [
    ['side', side],
    ['volatile', { enum: VOLATILE }],
    ['on', 'bool'],
  ],
  ability: [
    ['side', side],
    ['ability', below(counts.ABILITIES_COUNT)],
    ['show', 'bool'],
  ],
  item: [
    ['side', side],
    ['slot', 'slot'],
    ['item', below(counts.ITEMS_COUNT)],
  ],
  itemPopUp: [
    ['side', side],
    ['item', below(counts.ITEMS_COUNT)],
    ['flush', 'bool'],
  ],
  trapTurn: [
    ['side', side],
    ['move', below(counts.MOVES_COUNT_ALL)],
  ],
  flushTextBox: [],
  formChange: [
    ['side', side],
    ['species', species],
    ['look', { enum: FORM_LOOK }],
    ['lasting', 'bool'],
  ],
  showMon: [['side', side]],
  tera: [
    ['side', side],
    ['teraType', TYPE_KIND],
  ],
  moveType: [['type', TYPE_KIND]],
  megaEvolve: [
    ['side', side],
    ['species', species],
  ],
  zPower: [['side', side]],
  pause: [
    ['wait', { enum: WAIT }],
    ['lead', { bytes: 1, min: 0, max: PAUSE.leadMax }],
  ],
  dynamax: [['side', side]],
  dynamaxEnd: [['side', side]],
  together: [['count', 'u8']],
  illusionOff: [
    ['side', side],
    ['slot', 'slot'],
  ],
  printWait: [['wait', { enum: WAIT }]],
  terrain: [['terrain', { enum: TERRAIN }]],
  maxHp: [
    ['side', side],
    ['slot', 'slot'],
    ['maxHp', maxHp],
    ['hp', 'u16'],
  ],
  disguise: [
    ['side', side],
    ['slot', 'slot'],
  ],
  partEnd: [],
}

/** A trainer's fields; their offsets are TRAINER_OFFSET's under the same names. */
export const TRAINER_FIELDS: Fields<StreamTrainer> = [
  ['name', { text: TRAINER.nameLength }],
  ['trainerPic', below(counts.TRAINER_PIC_COUNT)],
  ['teamSize', 'u8'],
  ['revealed', 'u8'],
]

/** A mon's fields; their offsets are MON_OFFSET's under the same names. Species 0 is no mon. */
export const MON_FIELDS: Fields<StreamMon> = [
  ['species', species],
  ['maxHp', maxHp],
  ['level', { bytes: 1, min: 1, max: counts.MAX_LEVEL }],
  ['gender', { enum: GENDER }],
  ['shiny', 'bool'],
  ['nickname', { text: MON.nicknameLength }],
]

// The model of what the ROM holds of a battle while it plays a stream (#217): what stays with a
// party slot, what stands at a position, and the field. `effects.ts` changes it op by op,
// `state.ts` reads it from a stream and `catch-up.ts` sets it again.
import type { Side } from '../../script/types'
import { type BattlerPosition, type Op, sideOf } from '../stream/format'
import type { Instruction, Status, StreamMon, Terrain, Weather } from '../stream/instructions'

export type OpOf<K extends Op> = Extract<Instruction, { op: K }>

type Stat = OpOf<'stat'>['stat']
type Look = OpOf<'formChange'>['look']

/** The state a party slot's Pokémon shows in place of "Lv", which stays with the slot. */
type Gimmick = 'mega' | 'tera' | 'dynamax'

/** A Dynamax or a Tera, which a Pokémon takes in battle: `takenGimmicks` in the ROM. */
export type Taken = Exclude<Gimmick, 'mega'>

/** A form that FORM_CHANGE set, with the look it came with. */
export interface Form {
  readonly species: number
  readonly look: Look
}

/** What the ROM keeps with a party slot, on the field or off it. */
export interface SlotState {
  /** The species of the team table. */
  readonly base: number
  /** The maximum of the team table. */
  readonly tableMaxHp: number
  /** The party's maximum now: the table's, until a MAX_HP or a shared slot writes another. */
  maxHp: number
  /** The party's species now: the base, a form or a Mega. */
  species: number
  hp: number
  status: Status
  /** The held item; 0 is none. */
  item: number
  /** The form that a FORM_CHANGE marked lasting. */
  lasting?: Form
  gimmick?: Gimmick
  teraType?: number
}

/** The look of a Transform: the species copied, and the party slot it came from. */
interface Copy {
  readonly species: number
  readonly side: Side
  readonly slot: number
}

/** The charge turn that hides its user, and a target it lifts, until the hit. */
interface Hiding {
  readonly user: BattlerPosition
  readonly target: BattlerPosition
  readonly move: number
}

/** What a position holds: the Pokémon of `slot`, or the empty place it left. */
export interface PlaceState {
  readonly slot: number
  /** How the Pokémon left; undefined while it is out. */
  left?: 'faint' | 'withdraw'
  hp: number
  /** The battle mon's maximum, which a shared party slot need not have. */
  maxHp: number
  status: Status
  /** The battle's species, which a copy leaves alone. */
  species: number
  /** The gimmick the Pokémon took since it entered, which goes with it when its disguise ends. */
  took?: Taken
  /** The look of the last FORM_CHANGE since the Pokémon entered. */
  look?: Look
  stages: Partial<Record<Stat, number>>
  /** The ability the last ABILITY set. */
  ability?: number
  /** Whether that ability's pop-up is still up. */
  popUp: boolean
  /** Whether the Pokémon has a substitute, which the engine's hits and animations ask. */
  substitute: boolean
  /** Whether the doll stands in front of it; its MOVE raises it. */
  doll: boolean
  copy?: Copy
  hidden?: Hiding
  /** The party slot that the player's own Zoroark shows as since it entered (DISGUISE). */
  disguise?: number
}

export interface BattleState {
  readonly parties: Readonly<Record<Side, (SlotState | null)[]>>
  readonly places: Partial<Record<BattlerPosition, PlaceState>>
  weather: Weather
  terrain: Terrain
  /** The line in the text box; empty after FLUSH_TEXT_BOX. */
  text: string
  /** The MOVE a Baton Pass's switch asks for; TURN and SWITCH_IN clear it. */
  lastMove?: { readonly user: BattlerPosition; readonly move: number }
  /** A DISGUISE until the entry right behind it. */
  worn?: OpOf<'disguise'>
}

/** What the state reads of a party table. */
type Mons = readonly (Pick<StreamMon, 'species' | 'maxHp'> | null)[]

/** A party slot as the game builds it from a record, a table's or a MON's. */
export const slotOfMon = ({ species, maxHp }: Pick<StreamMon, 'species' | 'maxHp'>): SlotState => ({
  base: species,
  tableMaxHp: maxHp,
  maxHp,
  species,
  hp: maxHp,
  status: 'none',
  item: 0,
})

const slotsOf = (party: Mons): (SlotState | null)[] => party.map((mon) => mon && slotOfMon(mon))

/** The party slot that `position` and `slot` name; the stream's checks refuse an empty one. */
export const slotAt = (state: BattleState, position: BattlerPosition, slot: number): SlotState =>
  state.parties[sideOf(position)][slot] as SlotState

/** What stands at `position`; the order rules refuse an op at a position before its SEND_OUT. */
export const placeAt = (state: BattleState, position: BattlerPosition): PlaceState =>
  state.places[position] as PlaceState

/** The state before a stream's first instruction. */
export const freshState = ({ near, far }: Readonly<Record<Side, Mons>>): BattleState => ({
  parties: { near: slotsOf(near), far: slotsOf(far) },
  places: {},
  weather: 'none',
  terrain: 'none',
  text: '',
})

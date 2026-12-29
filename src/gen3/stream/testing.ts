// Spec helpers: a stream model with full team tables around the instructions under test.
import { encodeInstruction, encodeStream } from './encode'
import { STREAM, STREAM_FLAG, STREAM_OFFSET } from './format'
import type { Instruction, Party, Stream, StreamMon } from './instructions'

export const DUGTRIO: StreamMon = {
  species: 51,
  maxHp: 100,
  level: 100,
  gender: 'male',
  shiny: false,
  nickname: 'Dugtrio',
}

const SKARMORY: StreamMon = {
  species: 227,
  maxHp: 100,
  level: 100,
  gender: 'female',
  shiny: true,
  nickname: 'Machine Pass',
}

const MAGNETON: StreamMon = { ...DUGTRIO, species: 82, gender: 'none', nickname: 'Magneton' }

const NEAR_PARTY: Party = [DUGTRIO, MAGNETON, null, null, null, null]
const FAR_PARTY: Party = [SKARMORY, DUGTRIO, MAGNETON, SKARMORY, MAGNETON, DUGTRIO]

/** A stream with both trainers and parties set and the given instructions. */
export function streamOf(instructions: readonly Instruction[]): Stream {
  return {
    battleType: 'single',
    trainers: {
      near: { name: 'Alice', trainerPic: 0, teamSize: 6, revealed: 2 },
      far: { name: 'xXEricXx', trainerPic: 1, teamSize: 6, revealed: 6 },
    },
    parties: { near: NEAR_PARTY, far: FAR_PARTY },
    instructions,
  }
}

/** The same stream as a double's (#160). */
export function doubleOf(instructions: readonly Instruction[]): Stream {
  return { ...streamOf(instructions), battleType: 'double' }
}

/** INTRO and both leads out, near slot 0 and far slot 0: what the order rules ask before a MOVE. */
export const LEADS: readonly Instruction[] = [
  { op: 'intro' },
  { op: 'sendOut', side: 'near', slot: 0, hp: 100, status: 'none' },
  { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' },
]

/**
 * INTRO and a double's four leads out (#160), each side's right one first: the party's slot 0 at the
 * left and its slot 1 at the right.
 */
export const DOUBLE_LEADS: readonly Instruction[] = [
  { op: 'intro' },
  { op: 'sendOut', side: 'farRight', slot: 1, hp: 100, status: 'none' },
  { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' },
  { op: 'sendOut', side: 'nearRight', slot: 1, hp: 100, status: 'none' },
  { op: 'sendOut', side: 'near', slot: 0, hp: 100, status: 'none' },
]

/** Where the first instruction after LEADS starts in the stream's bytes. */
export const AFTER_LEADS = STREAM.tablesEnd + LEADS.flatMap(encodeInstruction).length

/** A stream with LEADS, then the given instructions. */
export const streamWithLeads = (instructions: readonly Instruction[]): Stream =>
  streamOf([...LEADS, ...instructions])

/**
 * The bytes of `stream` without the encoder's checks of END, the teams and the
 * order rules: a stream the decoder must refuse.
 */
export function rawBytes(stream: Stream): Uint8Array {
  const tables = encodeStream({
    ...stream,
    live: false,
    instructions: [{ op: 'end', outcome: 'tie' }],
  })
  const body = stream.instructions.flatMap(encodeInstruction)
  const bytes = new Uint8Array(STREAM.tablesEnd + body.length)
  bytes.set(tables.subarray(0, STREAM.tablesEnd))
  bytes.set(body, STREAM.tablesEnd)
  new DataView(bytes.buffer).setUint32(STREAM_OFFSET.instructionsLength, body.length, true)
  if (stream.live === true)
    bytes[STREAM_OFFSET.flags] = STREAM_FLAG.live | (bytes[STREAM_OFFSET.flags] ?? 0)
  return bytes
}

/**
 * A turn's CHOOSE (#191): four moves, one with few PP left, Tera as Water (the pinned tree's
 * TYPE_WATER) and the list's rows in the order 0, 2, 1, 3, 4, 5.
 */
export const CHOOSE_TURN: Instruction = {
  op: 'choose',
  menu: 'turn',
  moves: [
    { move: 33, pp: 35, maxPp: 35 },
    { move: 52, pp: 3, maxPp: 25 },
    { move: 57, pp: 15, maxPp: 15 },
    { move: 85, pp: 0, maxPp: 15 },
  ],
  gimmick: 'tera',
  gimmickValue: 12,
  gigantamax: false,
  trapped: false,
  order: [0, 2, 1, 3, 4, 5],
  position: 'near',
  taken: 6,
  back: false,
}

/** A switch's CHOOSE: the list at once, no moves, no Tera. */
export const CHOOSE_SWITCH: Instruction = {
  op: 'choose',
  menu: 'switch',
  moves: [
    { move: 0, pp: 0, maxPp: 0 },
    { move: 0, pp: 0, maxPp: 0 },
    { move: 0, pp: 0, maxPp: 0 },
    { move: 0, pp: 0, maxPp: 0 },
  ],
  gimmick: 'none',
  gimmickValue: 0,
  gigantamax: false,
  trapped: false,
  order: [1, 0, 2, 3, 4, 5],
  position: 'near',
  taken: 6,
  back: false,
}

/** Revival Blessing's CHOOSE (#231): the list of the fainted, with a switch's empty operands. */
export const CHOOSE_REVIVE: Instruction = {
  ...CHOOSE_SWITCH,
  menu: 'revive',
}

/** The turn's CHOOSE of a double's right Pokémon after the left one picked a switch to slot 1: B in
 * its action menu goes back to the left one. */
export const CHOOSE_RIGHT: Instruction = {
  ...CHOOSE_TURN,
  position: 'nearRight',
  taken: 1,
  back: true,
}

/** Each op at least once, in an order the order rules allow. */
export const EACH_OP: readonly Instruction[] = [
  { op: 'intro' },
  { op: 'sendOut', side: 'far', slot: 5, hp: 100, status: 'tox' },
  { op: 'sendOut', side: 'near', slot: 0, hp: 100, status: 'none' },
  { op: 'turn', number: 300 },
  CHOOSE_TURN,
  { op: 'printWait', wait: 'none' },
  { op: 'print', text: 'Go! Dugtrio!' },
  { op: 'withdraw', side: 'near' },
  { op: 'mon', side: 'far', slot: 1, mon: DUGTRIO },
  { op: 'disguise', side: 'near', slot: 0 },
  { op: 'switchIn', side: 'near', slot: 1, hp: 71, status: 'par' },
  { op: 'move', user: 'far', target: 'near', move: 191, animTurn: 1 },
  { op: 'hit', side: 'near', effectiveness: 'super' },
  { op: 'hp', side: 'near', hp: 0 },
  { op: 'together', count: 2 },
  { op: 'hit', side: 'far', effectiveness: 'normal' },
  { op: 'hit', side: 'near', effectiveness: 'normal' },
  { op: 'status', side: 'far', slot: 0, status: 'slp' },
  { op: 'stat', side: 'far', stat: 'evasion', stages: -2, arrows: 'several' },
  { op: 'anim', side: 'near', anim: 'statusFrz' },
  { op: 'weather', weather: 'hail' },
  { op: 'weather', weather: 'strongWinds' },
  { op: 'terrain', terrain: 'misty' },
  { op: 'anim', side: 'far', anim: 'restoreBg' },
  { op: 'anim', side: 'near', anim: 'infatuation' },
  { op: 'anim', side: 'near', anim: 'confusion' },
  { op: 'anim', side: 'far', anim: 'protectedItself' },
  { op: 'anim', side: 'near', anim: 'strongWinds' },
  { op: 'volatile', side: 'far', volatile: 'substitute', on: true },
  { op: 'ability', side: 'near', ability: 45, show: false },
  { op: 'item', side: 'far', slot: 3, item: 234 },
  { op: 'itemPopUp', side: 'near', item: 234, flush: true },
  { op: 'itemPopUp', side: 'far', item: 234, flush: false },
  { op: 'trapTurn', side: 'far', move: 83 },
  { op: 'formChange', side: 'far', species: 1051, look: 'change', lasting: false },
  { op: 'formChange', side: 'near', species: 1206, look: 'disguise', lasting: true },
  { op: 'formChange', side: 'near', species: 955, look: 'primal', lasting: true },
  { op: 'formChange', side: 'far', species: 1209, look: 'ultraBurst', lasting: true },
  { op: 'formChange', side: 'near', species: 1167, look: 'powerConstruct', lasting: true },
  { op: 'showMon', side: 'far' },
  { op: 'illusionOff', side: 'far', slot: 4 },
  { op: 'tera', side: 'far', teraType: 20 },
  { op: 'moveType', type: 1 },
  { op: 'megaEvolve', side: 'far', species: 906 },
  { op: 'zPower', side: 'far' },
  { op: 'anim', side: 'far', anim: 'hangedOn' },
  { op: 'pause', wait: 'short', lead: 1 },
  { op: 'maxHp', side: 'near', slot: 1, maxHp: 582, hp: 400 },
  {
    op: 'set',
    side: 'near',
    slot: 1,
    stats: { atk: 301, def: 202, spe: 403, spa: 104, spd: 505 },
    moves: [
      { move: 33, pp: 35, maxPp: 56 },
      { move: 0, pp: 0, maxPp: 0 },
      { move: 0, pp: 0, maxPp: 0 },
      { move: 0, pp: 0, maxPp: 0 },
    ],
  },
  { op: 'dynamax', side: 'near' },
  { op: 'dynamaxEnd', side: 'near' },
  { op: 'faint', side: 'near' },
  { op: 'partEnd' },
  CHOOSE_SWITCH,
  { op: 'flushTextBox' },
  { op: 'end', outcome: 'farWon' },
]

// The hand-made battles of `npm run wasm:jump` (#217): what no test replay holds at the start of a
// turn, a scene per turn. wasm-jump-hand-hp.ts holds those with real HP. src/gen3/ imports without file extensions, so this module loads
// through Vite's module runner with scripts/wasm-jump-plan.ts.
import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Instruction, Party, Stream, StreamMon } from '../src/gen3/stream/instructions.ts'
import { itemOf, moveOf, speciesOf, typeOf } from '../src/gen3/tables/lookup.ts'
import trainerPics from '../src/gen3/tables/trainer-pics.json'
import { monOf } from './rom-shot-mon.ts'

export type Ops = readonly Instruction[]
type Side = BattlerPosition
type Look = Extract<Instruction, { op: 'formChange' }>['look']

/** What happens in a turn, the line that stands at its end, and why the next turn's start parts. */
export interface Scene {
  readonly ops: Ops
  readonly line: string
  readonly known?: string
}

export interface HandBattle {
  readonly stream: Stream
  /** The turns whose picture parts, with the reason. */
  readonly known: ReadonlyMap<number, string>
}

export const party = (...mons: StreamMon[]): Party =>
  Array.from({ length: 6 }, (_, slot) => mons[slot] ?? null)

export const enter = (
  op: 'sendOut' | 'switchIn',
  side: Side,
  slot: number,
  hp = 100,
): Instruction => ({
  op,
  side,
  slot,
  hp,
  status: 'none',
})
export const switchTo = (side: Side, slot: number, hp?: number): Ops => [
  { op: 'withdraw', side },
  enter('switchIn', side, slot, hp),
]
export const move = (user: Side, target: Side, name: string, animTurn = 0): Instruction => ({
  op: 'move',
  user,
  target,
  move: moveOf(name).number,
  animTurn,
})
const form = (side: Side, name: string, look: Look, lasting: boolean): Instruction => ({
  op: 'formChange',
  side,
  species: speciesOf(name).number,
  look,
  lasting,
})
const mega = (side: Side, name: string): Instruction => ({
  op: 'megaEvolve',
  side,
  species: speciesOf(name).number,
})
export const hp = (side: Side, to: number): Instruction => ({ op: 'hp', side, hp: to })
export const doll = (side: Side): Ops => [
  move(side, side, 'Substitute'),
  { op: 'volatile', side, volatile: 'substitute', on: true },
]
const turnedTo = (type: string): number => {
  const number = typeOf(type)
  if (number === undefined) throw new Error(`the game has no type ${type}`)
  return number
}

/** The battle: `leads`, then each scene with its line and the TURN after it, then an END. */
export function battle(
  battleType: Stream['battleType'],
  parties: Stream['parties'],
  leads: Ops,
  scenes: readonly Scene[],
): HandBattle {
  const trainer = (name: string, trainerPic: number, side: Party) => {
    const mons = side.filter((mon) => mon !== null).length
    return { name, trainerPic, teamSize: mons, revealed: mons }
  }
  const played = scenes.flatMap(({ ops, line }, at): Ops => [
    ...ops,
    { op: 'print', text: line },
    { op: 'turn', number: at + 1 },
  ])
  const known = scenes.flatMap((scene, at) =>
    scene.known === undefined ? [] : [[at + 1, scene.known] as const],
  )
  return {
    stream: {
      battleType,
      trainers: {
        near: trainer('Ann', trainerPics.TRAINER_PIC_BRENDAN, parties.near),
        far: trainer('Bob', trainerPics.TRAINER_PIC_RED, parties.far),
      },
      parties,
      instructions: [
        { op: 'intro' },
        ...leads,
        ...played,
        { op: 'print', text: 'The battle stops here.' },
        { op: 'end', outcome: 'unknown' },
      ],
    },
    known: new Map(known),
  }
}

const SHINY_GONE = 'a copy keeps no shiny colours of a target that has left'
const DOLL_TINTED = 'the whole replay draws the doll white after a Terastallization behind it'

const SINGLE: readonly Scene[] = [
  { ops: [], line: 'Go! Ditto!' },
  { ops: [move('near', 'far', 'Transform')], line: 'Ditto transformed into Tyranitar!' },
  // The near HP in the red, where the beep plays.
  {
    ops: [hp('near', 15), ...switchTo('far', 1)],
    line: 'Bob sent out Skarmory!',
    known: SHINY_GONE,
  },
  { ops: [move('far', 'near', 'Fly')], line: 'Skarmory flew up high!', known: SHINY_GONE },
  {
    ops: [
      move('far', 'near', 'Fly', 1),
      { op: 'hit', side: 'near', effectiveness: 'normal' },
      hp('near', 9),
    ],
    line: 'Ditto was hit!',
    known: SHINY_GONE,
  },
  {
    ops: [
      ...switchTo('near', 1),
      { op: 'weather', weather: 'sun' },
      form('near', 'Castform-Sunny', 'change', false),
    ],
    line: 'Castform transformed!',
  },
  {
    ops: [...switchTo('far', 2), form('far', 'Mimikyu-Busted', 'disguise', true)],
    line: 'Its disguise served it as a decoy!',
  },
  {
    ops: [
      { op: 'withdraw', side: 'far' },
      { op: 'switchIn', side: 'far', slot: 0, hp: 70, status: 'brn' },
    ],
    line: 'Bob sent out Tyranitar!',
  },
  { ops: switchTo('far', 2, 80), line: 'Bob sent out Mimikyu!' },
  {
    ops: [
      { op: 'terrain', terrain: 'electric' },
      { op: 'anim', side: 'near', anim: 'restoreBg' },
    ],
    line: 'An electric current runs across the battlefield!',
  },
  { ops: [...switchTo('near', 2, 60), hp('near', 41)], line: 'Go! Charizard!' },
  // A disguise ends: Zoroark takes the place of its picture.
  { ops: [{ op: 'illusionOff', side: 'near', slot: 3 }], line: 'The illusion wore off!' },
  {
    ops: [...switchTo('near', 0, 9), move('near', 'far', 'Transform'), ...doll('near')],
    line: 'Ditto put in a substitute!',
  },
  { ops: [...switchTo('far', 3), mega('far', 'Sceptile-Mega')], line: 'Sceptile Mega Evolved!' },
  {
    ops: [
      ...switchTo('far', 1),
      { op: 'stat', side: 'far', stat: 'atk', stages: 2, arrows: 'none' },
    ],
    line: 'Bob sent out Skarmory!',
  },
  {
    ops: [{ op: 'tera', side: 'near', teraType: turnedTo('Water') }],
    line: 'Ditto has Terastallized!',
    known: DOLL_TINTED,
  },
  { ops: [...switchTo('far', 3), move('near', 'far', 'Tackle')], line: 'Bob sent out Sceptile!' },
  // A copy of an unshiny target, there and gone.
  {
    ops: [...switchTo('far', 1), ...switchTo('near', 3), move('near', 'far', 'Transform')],
    line: 'Zoroark transformed into Skarmory!',
  },
  { ops: switchTo('far', 3), line: 'Bob sent out Sceptile!' },
  {
    ops: [
      ...switchTo('far', 4),
      { op: 'item', side: 'far', slot: 4, item: itemOf('Red Orb').number },
      form('far', 'Groudon-Primal', 'primal', true),
    ],
    line: 'Groudon reverted to its primal state!',
  },
  { ops: switchTo('far', 1), line: 'Bob sent out Skarmory!' },
  { ops: switchTo('far', 4), line: 'Bob sent out Groudon!' },
  // A benched Pokémon falls asleep, and a Dynamax starts and ends.
  {
    ops: [
      { op: 'status', side: 'far', slot: 1, status: 'slp' },
      ...[...switchTo('near', 4), { op: 'dynamax', side: 'near' } as const],
    ],
    line: 'Snorlax grew huge!',
  },
  { ops: [{ op: 'dynamaxEnd', side: 'near' }], line: 'Snorlax returned to normal!' },
]

/** Ann's Ditto and four more against Bob's shiny Tyranitar and four more. */
export const single = (): HandBattle =>
  battle(
    'single',
    {
      near: party(
        monOf('Ditto', 'none'),
        monOf('Castform', 'male'),
        monOf('Charizard', 'male'),
        monOf('Zoroark', 'male'),
        monOf('Snorlax', 'male'),
      ),
      far: party(
        { ...monOf('Tyranitar', 'male'), shiny: true },
        monOf('Skarmory', 'male'),
        monOf('Mimikyu', 'male'),
        monOf('Sceptile', 'male'),
        monOf('Groudon', 'none'),
      ),
    },
    [
      { op: 'print', text: 'You are challenged by Bob!' },
      ...[enter('sendOut', 'far', 0), enter('sendOut', 'near', 0)],
    ],
    SINGLE,
  )

export const faint = (side: Side): Ops => [hp(side, 0), { op: 'faint', side }]

const DOUBLE: readonly Scene[] = [
  { ops: [], line: 'Go! Lucario! Go! Pelipper!' },
  { ops: [move('farRight', 'near', 'Sky Drop')], line: 'Zapdos took Lucario into the sky!' },
  {
    ops: [move('farRight', 'near', 'Sky Drop', 1), hp('near', 60), ...faint('far')],
    line: 'Tyranitar fainted!',
  },
  // A disguised Zoroark beside its model: both use one party slot, each with its own HP.
  {
    ops: [
      hp('nearRight', 30),
      { op: 'withdraw', side: 'near' },
      { op: 'switchIn', side: 'near', slot: 1, hp: 80, status: 'par' },
    ],
    line: 'Go! Pelipper!',
  },
  {
    ops: [{ op: 'illusionOff', side: 'near', slot: 2 }, ...faint('nearRight')],
    line: 'Pelipper fainted!',
  },
  {
    ops: [
      ...[enter('switchIn', 'far', 2), mega('far', 'Sceptile-Mega')],
      ...[enter('switchIn', 'nearRight', 3), move('nearRight', 'farRight', 'Transform')],
    ],
    line: 'Ditto transformed into Zapdos!',
  },
  {
    ops: [...switchTo('farRight', 3), ...switchTo('far', 1)],
    line: 'Bob sent out Zapdos!',
  },
  { ops: switchTo('far', 2), line: 'Bob sent out Sceptile!' },
]

/** Ann's Lucario and Pelipper against Bob's Tyranitar and Zapdos, with two more each. */
export const double = (): HandBattle =>
  battle(
    'double',
    {
      near: party(
        monOf('Lucario', 'male'),
        monOf('Pelipper', 'male'),
        monOf('Zoroark', 'male'),
        monOf('Ditto', 'none'),
      ),
      far: party(
        monOf('Tyranitar', 'male'),
        monOf('Zapdos', 'none'),
        monOf('Sceptile', 'male'),
        monOf('Castform', 'male'),
      ),
    },
    [
      ...[enter('sendOut', 'farRight', 1), enter('sendOut', 'far', 0)],
      ...[enter('sendOut', 'nearRight', 1), enter('sendOut', 'near', 0)],
    ],
    DOUBLE,
  )

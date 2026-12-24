// The hand-made battle of `npm run wasm:jump` for dolls, disguises and gimmicks (#240): a double on
// real HP whose ops stand as src/gen3/translate/ writes them. A scene ends at the turn of its
// number, so that turn opens with what it left, and its first frame shows it:
//
// - turn 2: Shed Tail, and Reshiram stands behind the doll its maker left;
// - turn 3: the doll has taken a hit and still stands;
// - turn 4: a hit has broken it;
// - turn 5: both of the near side stand behind a doll;
// - turn 6: Ally Switch, and each doll is at its Pokémon's new place;
// - turn 8: a Zoroark disguised as Latios beside Latios, on one party slot, burned and hurt;
// - turn 9: Ally Switch over the shared slot, each box with its own HP and status;
// - turn 11: the disguise, alone now, Dynamaxes;
// - turn 12: the disguise ends, and Zoroark has the Dynamax;
// - turn 13: the Dynamax ends;
// - turn 14: Latios, the copied Pokémon, enters without a Dynamax mark;
// - turn 16: a Zoroark disguised as Cyclizar Terastallizes;
// - turn 17: the disguise ends, and Zoroark has the Tera;
// - turn 18: Cyclizar, the copied Pokémon, enters without a Tera mark.
import { typeOf } from '../src/gen3/tables/lookup.ts'
import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Instruction } from '../src/gen3/stream/instructions.ts'
import { monOf } from './rom-shot-mon.ts'
import { dynamaxEnd, maxHp, real, withNumbers } from './wasm-jump-hand-hp.ts'
import {
  battle,
  doll as dollUp,
  enter,
  type HandBattle,
  hp,
  move,
  type Ops,
  party,
  type Scene,
  switchTo,
} from './wasm-jump-hand.ts'

const LATIOS = 0
const CYCLIZAR = 1
const ZOROARK = 2
const RESHIRAM = 3
const CRADILY = 4

const dollBroken = (side: BattlerPosition): Ops => [
  { op: 'anim', side, anim: 'substituteFade' },
  { op: 'volatile', side, volatile: 'substitute', on: false },
]

const hit = (target: BattlerPosition): Ops => [
  move('far', target, 'Tackle'),
  { op: 'hit', side: target, effectiveness: 'normal' },
]

const water = (side: BattlerPosition): Instruction => {
  const teraType = typeOf('Water')
  if (teraType === undefined) throw new Error('the game has no type Water')
  return { op: 'tera', side, teraType }
}

const DOLLS: readonly Scene[] = [
  { ops: [], line: 'Go! Cyclizar! Go! Cradily!' },
  {
    ops: [
      { op: 'stat', side: 'near', stat: 'atk', stages: 2, arrows: 'none' },
      move('near', 'near', 'Shed Tail'),
      { op: 'volatile', side: 'near', volatile: 'substitute', on: true },
      hp('near', 140),
      { op: 'print', text: 'Cyclizar shed its tail to create a decoy!' },
      ...switchTo('near', RESHIRAM, 319),
    ],
    line: 'Go! Reshiram!',
  },
  { ops: hit('near'), line: 'The substitute took damage for Reshiram!' },
  { ops: [...hit('near'), ...dollBroken('near')], line: 'Reshiram’s substitute faded!' },
  { ops: [...dollUp('near'), ...dollUp('nearRight')], line: 'Cradily put in a substitute!' },
  { ops: [move('near', 'near', 'Ally Switch')], line: 'Reshiram and Cradily switched places!' },
]

const SHARED: readonly Scene[] = [
  {
    ops: [...dollBroken('near'), ...dollBroken('nearRight')],
    line: 'Both substitutes faded!',
  },
  {
    ops: [
      ...switchTo('near', LATIOS, 301),
      { op: 'withdraw', side: 'nearRight' },
      maxHp('nearRight', LATIOS, 219, 219),
      enter('switchIn', 'nearRight', LATIOS, 219),
      { op: 'status', side: 'nearRight', slot: LATIOS, status: 'brn' },
      hp('near', 250),
      hp('nearRight', 120),
    ],
    line: 'Both were hurt!',
  },
  { ops: [move('near', 'near', 'Ally Switch')], line: 'Latios and Latios switched places!' },
]

/** The disguise stands at the left and its Latios leaves, so the Dynamax is the disguise's alone. */
const DYNAMAXED: readonly Scene[] = [
  { ops: switchTo('nearRight', CRADILY, 291), line: 'Go! Cradily!' },
  {
    ops: [
      { op: 'flushTextBox' },
      { op: 'print', text: 'Time to Dynamax!' },
      maxHp('near', LATIOS, 438, 240),
      { op: 'dynamax', side: 'near' },
      hp('near', 240),
    ],
    line: 'Latios grew huge!',
  },
  {
    ops: [maxHp('near', ZOROARK, 438, 240), { op: 'illusionOff', side: 'near', slot: ZOROARK }],
    line: 'The illusion wore off!',
  },
  {
    ops: [...dynamaxEnd('near', ZOROARK, 219, 120), hp('near', 120)],
    line: 'Zoroark returned to normal!',
  },
  {
    ops: [
      { op: 'withdraw', side: 'nearRight' },
      maxHp('nearRight', LATIOS, 301, 250),
      enter('switchIn', 'nearRight', LATIOS, 250),
    ],
    line: 'Go! Latios!',
  },
]

const TERASTALLIZED: readonly Scene[] = [
  {
    ops: [
      { op: 'withdraw', side: 'near' },
      maxHp('near', CYCLIZAR, 219, 219),
      enter('switchIn', 'near', CYCLIZAR, 219),
    ],
    line: 'Go! Cyclizar!',
  },
  { ops: [water('near')], line: 'Cyclizar has Terastallized!' },
  { ops: [{ op: 'illusionOff', side: 'near', slot: ZOROARK }], line: 'The illusion wore off!' },
  {
    ops: [
      { op: 'withdraw', side: 'nearRight' },
      maxHp('nearRight', CYCLIZAR, 281, 140),
      enter('switchIn', 'nearRight', CYCLIZAR, 140),
    ],
    line: 'Go! Cyclizar!',
  },
]

/** Ann's Latios, Cyclizar, Zoroark, Reshiram and Cradily against Bob's Tyranitar and Zapdos. */
export const doll = (): HandBattle =>
  withNumbers(
    battle(
      'double',
      {
        near: party(
          real('Latios', 'male', 301),
          real('Cyclizar', 'male', 281),
          real('Zoroark', 'male', 219),
          real('Reshiram', 'none', 319),
          real('Cradily', 'male', 291),
        ),
        far: party(monOf('Tyranitar', 'male'), monOf('Zapdos', 'none')),
      },
      [
        ...[enter('sendOut', 'farRight', 1), enter('sendOut', 'far', 0)],
        ...[enter('sendOut', 'nearRight', CRADILY, 291), enter('sendOut', 'near', CYCLIZAR, 281)],
      ],
      [...DOLLS, ...SHARED, ...DYNAMAXED, ...TERASTALLIZED],
    ),
    'gym',
  )

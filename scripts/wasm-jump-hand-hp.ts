// The hand-made battles of `npm run wasm:jump` with real HP (#218), with the near box's numbers and
// on a floor other than the Frontier's (#219). Their ops stand as src/gen3/translate/ writes them: a
// MAX_HP ahead of the op that shows it, and after a disguise the one that gives a shared slot back.
import type { BattlerPosition } from '../src/gen3/stream/format.ts'
import type { Background, Instruction, Stream, StreamMon } from '../src/gen3/stream/instructions.ts'
import { speciesOf } from '../src/gen3/tables/lookup.ts'
import {
  battle,
  doll,
  enter,
  faint,
  type HandBattle,
  hp,
  move,
  party,
  type Scene,
  switchTo,
} from './wasm-jump-hand.ts'
import { monOf } from './rom-shot-mon.ts'

const real = (name: string, gender: StreamMon['gender'], maxHp: number): StreamMon => ({
  ...monOf(name, gender),
  maxHp,
})

const maxHp = (side: BattlerPosition, slot: number, max: number, now: number): Instruction => ({
  op: 'maxHp',
  side,
  slot,
  maxHp: max,
  hp: now,
})

const dynamaxStart = (side: BattlerPosition, slot: number, max: number): Instruction[] => [
  { op: 'flushTextBox' },
  { op: 'print', text: 'Time to Dynamax!' },
  maxHp(side, slot, max, max),
  { op: 'dynamax', side },
  hp(side, max),
]

const dynamaxEnd = (side: BattlerPosition, slot: number, max: number, now: number) =>
  [
    { op: 'flushTextBox' },
    maxHp(side, slot, max, now),
    { op: 'dynamaxEnd', side },
  ] as const satisfies readonly Instruction[]

const withNumbers = ({ stream, known }: HandBattle, background: Background): HandBattle => ({
  stream: { ...stream, hpNumbers: true, background } satisfies Stream,
  known,
})

/** A Dynamax, a form with more HP on the bench, and a Dynamax that a faint ends. */
export const singleHp = (): HandBattle =>
  withNumbers(
    battle(
      'single',
      {
        near: party(real('Cradily', 'male', 291), real('Zygarde', 'none', 418)),
        far: party(real('Skarmory', 'male', 271)),
      },
      [enter('sendOut', 'far', 0, 271), enter('sendOut', 'near', 0, 291)],
      [
        { ops: [], line: 'Go! Cradily!' },
        {
          ops: [...dynamaxStart('near', 0, 582), hp('near', 400)],
          line: 'Cradily grew huge!',
        },
        { ops: [hp('near', 193), hp('far', 135)], line: 'Both were hit!' },
        {
          ops: [
            ...dynamaxEnd('near', 0, 291, 97),
            hp('near', 97),
            ...switchTo('near', 1, 300),
            maxHp('near', 1, 700, 500),
            {
              op: 'formChange',
              side: 'near',
              species: speciesOf('Zygarde-Complete').number,
              look: 'change',
              lasting: true,
            },
            hp('near', 500),
          ],
          line: 'Zygarde transformed into its Complete Forme!',
        },
        { ops: switchTo('near', 0, 97), line: 'Go! Cradily!' },
        { ops: switchTo('near', 1, 500), line: 'Go! Zygarde!' },
        {
          ops: [...dynamaxStart('near', 1, 1400), hp('near', 856)],
          line: 'Zygarde grew huge!',
        },
        {
          ops: [
            hp('near', 0),
            ...dynamaxEnd('near', 1, 700, 0),
            { op: 'pause', wait: 'short', lead: 0 },
            ...faint('near').slice(1),
          ],
          line: 'Zygarde fainted!',
        },
        { ops: [enter('switchIn', 'near', 0, 97)], line: 'Go! Cradily!' },
      ],
    ),
    'sidney',
  )

/**
 * After Latios at the left and Cradily at the right: they change places, take damage there, and
 * change again with a Substitute and with one of them dug in.
 */
// The game's move animation puts the doll back for the position that used the move, and after an
// Ally Switch the other ally stands there.
const NO_DOLL = 'the whole replay draws no doll for a Substitute that used Ally Switch'

const ALLY_SWITCHES: readonly Scene[] = [
  { ops: [move('near', 'near', 'Ally Switch')], line: 'Latios and Cradily switched places!' },
  { ops: [hp('near', 150), hp('nearRight', 250)], line: 'Both were hit!' },
  {
    ops: [
      { op: 'stat', side: 'near', stat: 'atk', stages: 2, arrows: 'none' },
      ...doll('near'),
      move('nearRight', 'nearRight', 'Ally Switch'),
    ],
    line: 'Latios and Cradily switched places!',
  },
  {
    ops: [move('near', 'far', 'Dig'), move('nearRight', 'nearRight', 'Ally Switch')],
    line: 'Latios burrowed its way under the ground!',
    known: NO_DOLL,
  },
  {
    ops: [move('nearRight', 'far', 'Dig', 1), hp('far', 40)],
    line: 'Tyranitar was hit!',
    known: NO_DOLL,
  },
]

/**
 * Ann's Latios at the left and a Zoroark disguised as it at the right: both play by Latios's party
 * slot, the Zoroark with a maximum of its own.
 */
export const doubleHp = (): HandBattle => {
  const disguisedIn = (now: number): Instruction[] => [
    { op: 'withdraw', side: 'nearRight' },
    maxHp('nearRight', 1, 219, now),
    enter('switchIn', 'nearRight', 1, now),
  ]
  return withNumbers(
    battle(
      'double',
      {
        near: party(
          real('Cradily', 'male', 291),
          real('Latios', 'male', 301),
          real('Zoroark', 'male', 219),
        ),
        far: party(monOf('Tyranitar', 'male'), monOf('Zapdos', 'none')),
      },
      [
        ...[enter('sendOut', 'farRight', 1), enter('sendOut', 'far', 0)],
        ...[enter('sendOut', 'nearRight', 0, 291), enter('sendOut', 'near', 1, 301)],
      ],
      [
        { ops: [], line: 'Go! Latios! Go! Cradily!' },
        { ops: disguisedIn(219), line: 'Go! Latios!' },
        { ops: [hp('near', 290), hp('nearRight', 120)], line: 'Both were hit!' },
        {
          ops: [{ op: 'illusionOff', side: 'nearRight', slot: 2 }, maxHp('near', 1, 301, 290)],
          line: 'The illusion wore off!',
        },
        // Out again under the disguise, and gone again with the slot holding its numbers.
        {
          ops: [...disguisedIn(200), hp('nearRight', 120), { op: 'withdraw', side: 'nearRight' }],
          line: 'Ann withdrew Latios!',
        },
        {
          ops: [maxHp('near', 1, 301, 290), hp('near', 200), enter('switchIn', 'nearRight', 0, 97)],
          line: 'Go! Cradily!',
        },
        ...ALLY_SWITCHES,
      ],
    ),
    'gym',
  )
}

// The two-turn stream of rom:shots and wasm:run (#189), written with the stream encoder as the
// hand-made stream is: Phantom Force's charge and hit, then Shadow Force's. The pinned expansion's
// script for either hit plays `playsewithpan SOUND_PAN_ATTACKER, SOUND_PAN_ATTACKER`, a pan where
// the song belongs, so the song number lies past the song table. The GBA reads the player from
// unmapped space there and plays nothing; the module must reach END on it as mGBA does.
// src/gen3/ imports without file extensions, so this module loads through Vite's module runner
// with scripts/rom-shot-stream.ts.
import { encodeStream } from '../src/gen3/stream/encode.ts'
import type { Instruction, Stream } from '../src/gen3/stream/instructions.ts'
import { moveOf } from '../src/gen3/tables/lookup.ts'
import { challenged } from '../src/gen3/text/phrases-field.ts'
import trainerPics from '../src/gen3/tables/trainer-pics.json'
import { monOf } from './rom-shot-mon.ts'

const PHANTOM_FORCE = moveOf('Phantom Force').number
const SHADOW_FORCE = moveOf('Shadow Force').number

// Each move charges on one turn, with its user as the target as the backend writes it, and hits
// on the next. Both hits are super effective; the second knocks Dragapult out.
const INSTRUCTIONS: readonly Instruction[] = [
  { op: 'intro' },
  { op: 'print', text: challenged('Bob') },
  { op: 'sendOut', side: 'far', slot: 0, hp: 100, status: 'none' },
  { op: 'print', text: 'Bob sent out Giratina!' },
  { op: 'sendOut', side: 'near', slot: 0, hp: 100, status: 'none' },
  { op: 'print', text: 'Go! Dragapult!' },
  { op: 'turn', number: 1 },
  { op: 'print', text: 'Dragapult used Phantom Force!' },
  { op: 'print', text: 'Dragapult vanished instantly!' },
  { op: 'move', user: 'near', target: 'near', move: PHANTOM_FORCE, animTurn: 0 },
  { op: 'turn', number: 2 },
  { op: 'print', text: 'Dragapult used Phantom Force!' },
  { op: 'move', user: 'near', target: 'far', move: PHANTOM_FORCE, animTurn: 1 },
  { op: 'hit', side: 'far', effectiveness: 'super' },
  { op: 'hp', side: 'far', hp: 45 },
  { op: 'print', text: 'It’s super effective!' },
  { op: 'print', text: 'Foe Giratina used Shadow Force!' },
  { op: 'print', text: 'Foe Giratina vanished instantly!' },
  { op: 'move', user: 'far', target: 'far', move: SHADOW_FORCE, animTurn: 0 },
  { op: 'turn', number: 3 },
  { op: 'print', text: 'Foe Giratina used Shadow Force!' },
  { op: 'move', user: 'far', target: 'near', move: SHADOW_FORCE, animTurn: 1 },
  { op: 'hit', side: 'near', effectiveness: 'super' },
  { op: 'hp', side: 'near', hp: 0 },
  { op: 'print', text: 'It’s super effective!' },
  { op: 'faint', side: 'near' },
  { op: 'print', text: 'Dragapult fainted!' },
  { op: 'print', text: 'Bob won the battle!' },
  { op: 'end', outcome: 'farWon' },
]

export function twoTurnStream(): Stream {
  return {
    battleType: 'single',
    trainers: {
      near: {
        name: 'Alice',
        trainerPic: trainerPics.TRAINER_PIC_BRENDAN,
        teamSize: 1,
        revealed: 1,
      },
      far: { name: 'Bob', trainerPic: trainerPics.TRAINER_PIC_MAY, teamSize: 1, revealed: 1 },
    },
    parties: {
      near: [monOf('Dragapult', 'male'), null, null, null, null, null],
      far: [monOf('Giratina', 'none'), null, null, null, null, null],
    },
    instructions: INSTRUCTIONS,
  }
}

export function twoTurnBytes(): Uint8Array {
  return encodeStream(twoTurnStream())
}

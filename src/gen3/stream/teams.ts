// The rules between the team tables and the instructions, as the ROM's validator holds them
// (ValidateTeams, ValidateOperands): the near trainer pic has a back pic and the far one a front
// pic, each side's party holds a mon, and an operand that names a party slot names one that holds
// a mon. The encoder and the decoder both check them here.
import type { Side } from '../../script/types'
import { Gen3Error } from '../errors'
import { DRAWN_VIEW, fitsSide } from '../tables/avatars'
import { SIDE, sideOf } from './format'
import type { Stream } from './instructions'
import { instructionAt, POSITION_WORDS } from './order'

export function checkTeams({ trainers, parties, instructions }: Stream): void {
  for (const side of Object.keys(SIDE) as Side[]) {
    const pic = trainers[side].trainerPic
    if (!fitsSide(side, pic)) {
      throw new Gen3Error(`the ${side} trainer pic ${String(pic)} has no ${DRAWN_VIEW[side]} pic`)
    }
    if (parties[side].every((mon) => mon === null)) {
      throw new Gen3Error(`the ${side} party holds no mon`)
    }
  }
  checkSlots(parties, instructions)
}

/** Each operand that names a party slot names one that holds a mon: the table's, or that of a MON
 * before it (#258). */
function checkSlots(parties: Stream['parties'], instructions: Stream['instructions']): void {
  const filled = new Set<string>()
  instructions.forEach((instruction, at) => {
    if (instruction.op === 'mon') {
      filled.add(`${instruction.side} ${String(instruction.slot)}`)
      return
    }
    if (!('slot' in instruction)) return
    const { op, side, slot } = instruction
    const party = sideOf(side)
    if ((parties[party][slot] ?? null) !== null || filled.has(`${party} ${String(slot)}`)) return
    const named = `the ${POSITION_WORDS[side]} position's party`
    const where = `names slot ${String(slot + 1)} of ${named}, which holds no Pokémon`
    throw new Gen3Error(`${instructionAt(at, op)} ${where}`)
  })
}

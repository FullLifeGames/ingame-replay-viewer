// The end of a gimmick at the faint (#271): Showdown ends the Mega Evolution, the Dynamax and the
// Terastallization there, so a revival brings the Pokémon back without it. Whose gimmick it is where
// two Pokémon share a slot stands in `shared-slots.test.ts`.
import { describe, expect, it } from 'vitest'

import type { Instruction } from '../stream/instructions'
import { DUGTRIO } from '../stream/testing'
import { expectEveryTurn, faint, hp, maxHp, single, stateAt, switchIn } from './disguise-testing'

const MEGA: Instruction = { op: 'megaEvolve', side: 'near', species: 906 }
const FALLS = [hp('near', 0), faint('near')]
/** The next one comes in, and the fallen one is revived with half its HP. */
const REVIVED = [...switchIn('near', 1, 301).slice(1), maxHp('near', 0, 291, 145)]

describe('a gimmick at the faint', () => {
  it.each<[string, Instruction]>([
    ['a Mega Evolution', MEGA],
    ['a Terastallization', { op: 'tera', side: 'near', teraType: 11 }],
    ['a Dynamax', { op: 'dynamax', side: 'near' }],
  ])('ends: %s', (_, start) => {
    const [slot] = stateAt(single([start, ...FALLS], []), 3).parties.near
    expect([slot?.gimmick, slot?.teraType]).toEqual([undefined, undefined])
  })

  it('takes the species of a Mega with it at the next entry', () => {
    const back = single([MEGA, ...FALLS], REVIVED, switchIn('near', 0, 145), [])
    expect(stateAt(back, 5).places.near).toMatchObject({ slot: 0, species: DUGTRIO.species })
    expectEveryTurn(back)
  })
})

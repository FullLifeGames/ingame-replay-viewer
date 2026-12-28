// The battles of the module's live runs that keep the other side's pick back (#265,
// wasm-live-held.ts): `held` plays the practice battle's sample teams and stands at a KO of the foe
// and at a pivot of its own, `held-doubles` stands at one KO and at two in Doubles OU, and in
// `late-held` the player's Showdown tab reloads while the foe picks after a KO, from turn 4 on.
import { PRACTICE, type Setup } from './wasm-live-battle.ts'
import { DOUBLES } from './wasm-live-double-setups.ts'

export const HELD_SETUPS: readonly (readonly [string, Setup])[] = [
  ['held', { ...PRACTICE, held: ['ko', 'pivot'] }],
  ['held-doubles', { ...DOUBLES, held: ['oneKo', 'twoKos'] }],
  ['late-held', { ...PRACTICE, late: 4, held: ['startKo'] }],
]

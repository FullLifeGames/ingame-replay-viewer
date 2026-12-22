// Helpers for the specs of a two-turn move's first turn and of Sky Drop (#225): the commands they
// expect, on the invented numbers of REPLAY_NUMBERS.
import type { ServerCommand } from '../server-cmd.ts'
import { cmd } from './effect-testing.ts'
import { gen5Move } from './names.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

/** SC_MOVE_MSG of the Pokémon `monId`. */
export const moveMsg = (monId: number, move: string): ServerCommand =>
  cmd('SC_MOVE_MSG', monId, gen5Move(move))

/** SC_MOVE_ANIM with the plain look, from position `from` to position `to`. */
export const chargeLook = (from: number, to: number, move: string): ServerCommand =>
  cmd('SC_MOVE_ANIM', from, to, gen5Move(move), 0)

/** The same with the release's look. */
export const releaseLook = (from: number, to: number, move: string): ServerCommand =>
  cmd('SC_MOVE_ANIM', from, to, gen5Move(move), NUMBERS.flow.chargeRelease)

export const hide = (monId: number): ServerCommand => cmd('SC_SET_MON_VISIBLE', monId, 1)
export const show = (monId: number): ServerCommand => cmd('SC_SET_MON_VISIBLE', monId, 0)

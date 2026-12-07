// The two scenes of the S6 run of the Gen 5 spike (#72) and the text lines it logs beside them.
// In both the game decides nothing: the first block takes the far Pokémon to an HP that no damage
// roll of the move gives, and the second answers from the far side with no button between. The
// "unknown" scene uses moves the near Pokémon does not know. Moves come from @pkmn/dex by name;
// in Gen 5 the game's move numbers are the dex numbers. A double's moment (#167, J7) runs between
// the near side's left and the far side's right, which a single's position would miss.
import { Dex } from '@pkmn/dex'

import { clientOf } from '../src/gen5/backend/slots.ts'
import { type BattleMonReading, battlePos } from '../src/gen5/battle-mons.ts'
import type { BattleSetup, TextNumbers } from '../src/gen5/bw2-numbers.ts'
import type { ParkSides } from '../src/gen5/direct-park.ts'
import type { Moment } from '../src/gen5/moment.ts'
import { moveLabel } from './gen5-move-lines.ts'

export type SceneName = 'known' | 'unknown'

/** A replay side: the near one at the bottom of the screen, the far one at the top. */
export type Side = 'near' | 'far'

/** The text banks of pokebw2 that the run reads its lines from: the move lines, the standard
 * lines and the set lines. */
export const TEXT_BANKS = {
  move: 'res/text/system/0016.txt',
  standard: 'res/text/system/0019.txt',
  set: 'res/text/system/0018.txt',
}

/** Per scene: the near Pokémon's move and the far HP after it, the far one's move and the near
 * HP after it. */
const SCENES: Record<SceneName, { near: string; farHp: number; far: string; nearHp: number }> = {
  known: { near: 'Tackle', farHp: 1, far: 'Tackle', nearHp: 7 },
  unknown: { near: 'Flamethrower', farHp: 3, far: 'Hydro Pump', nearHp: 2 },
}

function dexMove(name: string) {
  const move = Dex.forGen(5).moves.get(name)
  if (!move.exists) throw new Error(`@pkmn/dex knows no move ${name}`)
  return move
}

const moveNumber = (name: string) => dexMove(name).num

/** The move that `side`'s Pokémon uses in `scene`. */
export function sceneMove(scene: SceneName, side: Side): string {
  return SCENES[scene][side]
}

/** The move label of `side`'s move in `scene` in the move bank `moves` by the client's rule
 * (gen5-move-lines.ts); a scene shows that line, so it fails without it. */
export function sceneLineLabel(
  scene: SceneName,
  side: Side,
  moves: string,
  rule: TextNumbers['moveMessage'],
): string {
  const move = sceneMove(scene, side)
  const label = moveLabel(moves, rule, moveNumber(move), side)
  if (label === undefined) throw new Error(`the text bank has no line label for ${move}`)
  return label
}

type Style = ParkSides['style']

/** Each side's place in front that a moment takes, by style: the near side's left, and the far
 * side's one Pokémon in a single or its right in a double. */
const PLACES: Record<Style, Record<Side, number>> = {
  single: { near: 0, far: 0 },
  double: { near: 0, far: 1 },
}

/** The near and far Pokémon of a scene. */
type SceneMons = Record<Side, BattleMonReading>

/** The Pokémon of a scene from the battle read at the action menu: the near one in front, and the
 * far one at its place of PLACES. A double's front Pokémon hold party slots 0 and 1, so the far
 * side's right is the far party's slot 1. */
export function sceneMons(
  battle: SceneMons & { parties: Record<Side, { mons: readonly BattleMonReading[] }> },
  style: Style,
): SceneMons {
  if (style === 'single') return { near: battle.near, far: battle.far }
  const far = battle.parties.far.mons[PLACES.double.far]
  if (far === undefined) throw new Error("the far party holds no Pokémon at the far side's right")
  return { near: battle.near, far }
}

/** The scene's two blocks, each Pokémon at its place of PLACES in the setup of `battle`'s
 * style. */
export function sceneBlocks(
  scene: SceneName,
  mons: SceneMons,
  battle: { style: Style; setup: BattleSetup },
  stdMessage: number,
): { name: string; moment: Moment }[] {
  const plan = SCENES[scene]
  const { style, setup } = battle
  const side = (mon: BattleMonReading, of: Side) => ({
    monId: mon.monId,
    pos: battlePos(setup, clientOf(setup, of), PLACES[style][of]),
  })
  const near = side(mons.near, 'near')
  const far = side(mons.far, 'far')
  const hp = (mon: BattleMonReading) => ({ hp: mon.hp, maxHp: mon.maxHp })
  return [
    {
      name: 'b1',
      moment: {
        attacker: near,
        target: { ...far, ...hp(mons.far) },
        move: moveNumber(plan.near),
        hpAfter: plan.farHp,
        stdMessage,
      },
    },
    {
      name: 'b2',
      moment: {
        attacker: far,
        target: { ...near, ...hp(mons.near) },
        move: moveNumber(plan.far),
        hpAfter: plan.nearHp,
      },
    },
  ]
}

const lines = (bank: string) => bank.split('\n')

/** The message ID of `label` in a text bank of pokebw2's res/text: its line, counted from 0. */
export function textId(bank: string, label: string): number {
  const id = lines(bank).findIndex((line) => line.startsWith(`${label} =`))
  if (id < 0) throw new Error(`the text bank has no ${label}`)
  return id
}

/** The text of message `id` in a text bank, as pokebw2 writes it; throws by the message's label,
 * never by its ID, since CI's log is public. */
export function textLine(bank: string, id: number): string {
  const line = lines(bank)[id] ?? ''
  const [label] = line.split(' ', 1)
  if (!label) throw new Error('the text bank ends before the message')
  const at = line.indexOf(' = ')
  if (at < 0) throw new Error(`the text bank has no text behind ${label}`)
  return line.slice(at + 3)
}

import { describe, expect, it } from 'vitest'

import { GEN5_DOUBLES_LINES as DOUBLES } from './doubles-lines.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { cmd, constant, effectScript, FAR, NEAR } from './effect-testing.ts'
import { said, singlePlayed } from './hit-item-testing.ts'
import { GEN5_LINES } from './lines.ts'
import { gen5Move } from './names.ts'
import { buildGen5Replay } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'

// Lightning Rod and Storm Drain draw a move to their holder (#225): HandlerLightningRodStart, which
// serves both, says inside the holder's pop-up that it took the attack, after the move's line and
// before any target is taken out. Dugtrio (mon ID 40) attacks Tyranitar (10), which stands in for
// each holder.
const [DUGTRIO, TYRANITAR] = [NEAR.firstMonId, FAR.firstMonId]

const popup = (...commands: ReturnType<typeof said>[]) => [
  cmd('SC_ABILITY_POPUP_IN', TYRANITAR),
  ...commands,
  cmd('SC_ABILITY_POPUP_OUT', TYRANITAR),
]
const took = popup(said(DOUBLES.drewAttack, TYRANITAR))
const moveMsg = (move: string) => cmd('SC_MOVE_MSG', DUGTRIO, gen5Move(move))
const draw = (ability: string) => `|-activate|p2a: Tyranitar|ability: ${ability}`
const moveLine = (move: string) => `|move|p1a: Dugtrio|${move}|p2a: Tyranitar`
const raise = (ability: string) => [
  `|-ability|p2a: Tyranitar|${ability}|boost`,
  '|-boost|p2a: Tyranitar|spa|1',
]
const raised = () => {
  const args = [TYRANITAR, constant('BATTLEMON_SP_ATTACK_STAGE'), 1]
  return popup(
    cmd('SC_OP_RAISE_STAT_STAGE', ...args),
    cmd('SC_STAT_UP_EFFECT', ...args),
    said(LINES.statRose, ...args),
  )
}

/** The commands with no hidden window, of a single. */
const played = (...lines: string[]) => {
  const { commands, unplayed } = singlePlayed(lines)
  expect(unplayed).toEqual([])
  return commands
}

describe.each([
  ['Lightning Rod', 'Thunderbolt'],
  ['Storm Drain', 'Scald'],
])('%s drawing %s', (ability, move) => {
  it('says that it took the attack, then raises, with no look', () => {
    expect(played(moveLine(move), draw(ability), ...raise(ability))).toEqual([
      moveMsg(move),
      ...took,
      ...raised(),
    ])
  })

  it('says it at the limit, then that it has no effect, with no look', () => {
    const lines = [
      moveLine(move),
      draw(ability),
      `|-immune|p2a: Tyranitar|[from] ability: ${ability}`,
    ]
    expect(played(...lines)).toEqual([
      moveMsg(move),
      ...took,
      ...popup(said(LINES.noEffect, TYRANITAR)),
    ])
  })

  // The control: with no line of the draw the raise plays as before.
  it('keeps the raise of a move that was not drawn', () => {
    expect(played(moveLine(move), ...raise(ability))).toEqual([moveMsg(move), ...raised()])
  })
})

// Scene: a Ground type holds Lightning Rod. Its type takes it out before the ability does, so the
// move says only that it does not affect it.
describe('an immune holder', () => {
  it('takes the attack and is not affected, with no look', () => {
    const commands = played(
      moveLine('Thunder Wave'),
      draw('Lightning Rod'),
      '|-immune|p2a: Tyranitar',
    )
    expect(commands).toEqual([
      moveMsg('Thunder Wave'),
      ...took,
      said(GEN5_LINES.doesNotAffect, TYRANITAR),
    ])
  })
})

// Scene: a drawn move that hits. ServerControl_ExecuteMove reserves the animation's place before
// the draw's line, so the look stands ahead of the pop-up.
describe('a drawn move that hits', () => {
  it('shows its look, then the pop-up, then the hit', () => {
    const commands = played(
      moveLine('Thunderbolt'),
      draw('Lightning Rod'),
      '|-damage|p2a: Tyranitar|50/100',
    )
    expect(commands.map(({ command }) => command).slice(0, 5)).toEqual([
      'SC_MOVE_MSG',
      'SC_MOVE_ANIM',
      'SC_ABILITY_POPUP_IN',
      'SC_MSG_SET',
      'SC_ABILITY_POPUP_OUT',
    ])
  })

  it('leaves a draw that follows no move in the list', () => {
    const script = effectScript(draw('Lightning Rod'))
    const { fallbacks } = buildGen5Replay(script, NUMBERS, 'short')
    expect(fallbacks.filter(({ kind }) => kind === 'unplayed')).toHaveLength(1)
  })
})

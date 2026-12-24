import { describe, expect, it } from 'vitest'

import { gen9SceneOf, pause } from '../testing'

const substitute = (on: boolean) => ({ op: 'volatile', side: 'near', volatile: 'substitute', on })

// `BattleScript_EffectShedTail` moves the bar, then says its own line with no pause before it; with a
// Substitute up it goes to `BattleScript_AlreadyHasSubstitute`, as Substitute does (#240).
describe('Shed Tail (#240)', () => {
  const used = '|move|p1a: Dugtrio|Shed Tail|p1a: Dugtrio'

  it('moves the bar, then says that it shed its tail, with no pause between', () => {
    const { steps } = gen9SceneOf(
      '|turn|2',
      used,
      '|-start|p1a: Dugtrio|Substitute|[from] move: Shed Tail',
      '|-damage|p1a: Dugtrio|50/100',
    )
    expect(steps.slice(-3)).toEqual([
      substitute(true),
      { op: 'hp', side: 'near', hp: 50 },
      'Dugtrio shed its tail to create a decoy!',
    ])
  })

  // The ROM brings a doll in with any SWITCH_IN behind a MOVE of Shed Tail by the same position
  // (Replay_OpSwitchIn), so a failed one must write no MOVE.
  it.each(['', '|[weak]'])('writes no MOVE when it fails (-fail%s)', (why) => {
    const { steps } = gen9SceneOf('|turn|2', used, `|-fail|p1a: Dugtrio|move: Shed Tail${why}`)
    expect(steps.filter((step) => typeof step === 'object' && 'op' in step)).not.toContainEqual(
      expect.objectContaining({ op: 'move' }),
    )
  })

  it('pauses, then says the Substitute is up already, when it fails on one', () => {
    const { steps } = gen9SceneOf('|turn|2', used, '|-fail|p1a: Dugtrio|move: Shed Tail')
    expect(steps.slice(-2)).toEqual([pause('short', 0), 'Dugtrio already has a substitute!'])
  })
})

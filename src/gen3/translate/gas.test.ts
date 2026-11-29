// Neutralizing Gas's end in the game's order (#127). On a switch the game says "come back" and
// returns the holder to its ball (`BattleScript_ActionSwitch`, `BattleScript_DoSwitchOut`) before
// `switchoutabilities` runs `BattleScript_NeutralizingGasExits`; the log puts the end first. On a
// faint `Cmd_tryfaintmon` runs the gas script before `BattleScript_FaintBattler`; the log puts the
// end after the faint.
import { describe, expect, it } from 'vitest'

import { NEXT } from '../../script/testing'
import { plain, sceneOf, streamOfLog } from '../testing'

const GAS_OVER = 'The effects of the neutralizing gas wore off!'
const GAS_ENDS = '|-end|p1a: Dugtrio|ability: Neutralizing Gas'
const ZAPDOS = '|switch|p1a: Zapdos|Zapdos|71/100'

describe('Neutralizing Gas on a switch', () => {
  // Scene: Dugtrio holds Neutralizing Gas and Alice calls it back for Zapdos.
  it('wears off after the holder is back in its ball', () => {
    const result = streamOfLog(GAS_ENDS, ZAPDOS)
    const scene = result.instructions.filter(({ line }) => line >= NEXT)
    expect(scene.map(({ line, instruction }) => [line, plain(instruction)])).toEqual([
      [NEXT + 1, 'Dugtrio, come back!'],
      [NEXT + 1, { op: 'withdraw', side: 'near' }],
      [NEXT, GAS_OVER],
      [NEXT + 1, 'Go! Zapdos!'],
      [NEXT + 1, { op: 'switchIn', side: 'near', slot: 1, hp: 71, status: 'none' }],
      [NEXT + 1, { op: 'end', outcome: 'unknown' }],
    ])
    expect(result.fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  // Scene: Tyranitar's gas ends, then Alice switches Dugtrio out.
  it("wears off in place when the switch replaces another Pokémon than the gas's holder", () => {
    const scene = sceneOf('|-end|p2a: Tyranitar|ability: Neutralizing Gas', ZAPDOS).map(plain)
    expect(scene.slice(0, 3)).toEqual([
      GAS_OVER,
      'Dugtrio, come back!',
      { op: 'withdraw', side: 'near' },
    ])
  })
})

describe('Neutralizing Gas on a faint', () => {
  // Scene: Dugtrio, holding Neutralizing Gas, faints.
  it('wears off before the faint and its line', () => {
    const result = streamOfLog('|faint|p1a: Dugtrio', GAS_ENDS)
    const scene = result.instructions.filter(({ line }) => line >= NEXT)
    expect(scene.map(({ line, instruction }) => [line, plain(instruction)])).toEqual([
      [NEXT + 1, GAS_OVER],
      [NEXT, { op: 'faint', side: 'near' }],
      [NEXT, 'Dugtrio fainted!'],
      [NEXT + 1, { op: 'end', outcome: 'unknown' }],
    ])
    expect(result.fallbacks.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  // Scene: Dugtrio faints, then another line comes before its gas ends. Showdown writes a holder's
  // ends right after its own faint (`faintMessages`), so only other ends stand between.
  it('looks no further than the next turn or an event of another kind than an end', () => {
    for (const between of ['|turn|2', '|faint|p2a: Tyranitar']) {
      const scene = sceneOf('|faint|p1a: Dugtrio', between, GAS_ENDS).map(plain)
      expect(scene.slice(0, 2)).toEqual([{ op: 'faint', side: 'near' }, 'Dugtrio fainted!'])
      expect(scene.at(-1)).toEqual(GAS_OVER)
    }
    const after = sceneOf(
      '|faint|p1a: Dugtrio',
      '|-end|p1a: Dugtrio|Leech Seed|[silent]',
      GAS_ENDS,
    ).map(plain)
    expect(after.slice(0, 2)).toEqual([GAS_OVER, { op: 'faint', side: 'near' }])
  })
})

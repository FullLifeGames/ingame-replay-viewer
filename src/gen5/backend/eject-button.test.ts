import { describe, expect, it } from 'vitest'

import { buildBattleScript } from '../../script/build.ts'
import { GEN5_EFFECT_LINES as LINES } from './effect-lines.ts'
import { doublePlayed, gone, said, used } from './hit-item-testing.ts'
import { buildLiveReplay, liveStart, newBlocks } from './live-replay.ts'
import { setOf, startedBattle } from './live-testing.ts'
import type { Gen5Block } from './replay.ts'
import { REPLAY_NUMBERS as NUMBERS } from './replay.fixtures.ts'
import { cureOps } from './status.ts'
import {
  cmd,
  FAR,
  NEAR,
  recall,
  sendIn,
  SKARMORY_IN,
  SWITCH_OUT,
  writtenAt,
} from './switch-testing.ts'

// The invented battle of switch-testing.ts: Dugtrio, mon ID 40, leads for Alice, and Skarmory, 41,
// comes in for it. HandlerEjectButtonReaction and HandlerEjectButtonUse show the item used and its
// line, and BattleHandler_Switch takes the holder out with no recall line; the item goes, and the
// server's mid-turn switch-in sends the next one in (#225).
const HIT = ['|move|p2a: Tyranitar|Waterfall|p1a: Dugtrio', '|-damage|p1a: Dugtrio|60/100']
const BUTTON = '|-enditem|p1a: Dugtrio|Eject Button'
const EJECTED = [used(40), said(LINES.ejectButton, 40)]
const OUT = cmd('SC_RECALL', NEAR.pos, SWITCH_OUT)
const CLEAR = cmd('SC_OP_CLEAR_FOR_SWITCH', 40)
const AWAY = [OUT, CLEAR, ...gone(40, 'Eject Button'), ...sendIn(NEAR, 1, 1)]

describe('a switch by an Eject Button', () => {
  it('shows the use and its line at the item’s end, and no recall line at the switch', () => {
    const lines = [...HIT, BUTTON, SKARMORY_IN]
    expect(writtenAt(3, ...lines)).toEqual({ commands: EJECTED, fallbacks: [] })
    expect(writtenAt(4, ...lines)).toEqual({ commands: AWAY, fallbacks: [] })
  })

  it('cures a status by Natural Cure as the holder leaves', () => {
    const lines = [
      '|-status|p1a: Dugtrio|par',
      ...HIT,
      BUTTON,
      '|-curestatus|p1a: Dugtrio|par|[from] ability: Natural Cure|[silent]',
      SKARMORY_IN,
    ]
    expect(writtenAt(6, ...lines).commands).toEqual([
      OUT,
      ...cureOps({ numbers: NUMBERS }, 40),
      ...AWAY.slice(1),
    ])
  })

  it('ends the holder’s trap as it leaves', () => {
    const lines = [
      '|move|p1a: Dugtrio|Mean Look|p2a: Tyranitar',
      '|-activate|p2a: Tyranitar|trapped',
      ...HIT,
      BUTTON,
      SKARMORY_IN,
    ]
    const { commands } = writtenAt(6, ...lines)
    expect(commands).toEqual([
      OUT,
      cmd('SC_OP_CURE_MON_DEPENDENT_CONDITIONS', 10, 40),
      cmd('SC_OP_CURE_MON_DEPENDENT_CONDITIONS', 40, 40),
      cmd('SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON', 40),
      ...AWAY.slice(1),
    ])
  })

  it('keeps the recoil of the attacker between the item and the switch', () => {
    const recoil = '|-damage|p2a: Tyranitar|90/100|[from] item: Life Orb'
    const lines = [...HIT, recoil, BUTTON, SKARMORY_IN]
    expect(writtenAt(4, ...lines)).toEqual({ commands: EJECTED, fallbacks: [] })
    expect(writtenAt(5, ...lines).commands).toEqual(AWAY)
  })

  it('switches the holder that a U-turn hits, and leaves its user in place', () => {
    const lines = [
      '|move|p1a: Dugtrio|U-turn|p2a: Tyranitar',
      '|-damage|p2a: Tyranitar|60/100',
      '|-enditem|p2a: Tyranitar|Eject Button',
      '|switch|p2a: Blissey|Blissey, F|100/100',
    ]
    expect(writtenAt(4, ...lines)).toEqual({
      commands: [
        cmd('SC_RECALL', FAR.pos, SWITCH_OUT),
        cmd('SC_OP_CLEAR_FOR_SWITCH', 10),
        ...gone(10, 'Eject Button'),
        ...sendIn(FAR, 1, 1),
      ],
      fallbacks: [],
    })
  })

  it('keeps the recall line of the holder that comes back and leaves by choice', () => {
    const lines = [
      ...HIT,
      BUTTON,
      SKARMORY_IN,
      '|turn|2',
      '|switch|p1a: Dugtrio|Dugtrio, M|60/100',
      '|turn|3',
      SKARMORY_IN,
    ]
    expect(writtenAt(8, ...lines).commands.slice(0, 3)).toEqual(recall(NEAR, 40))
  })

  it('keeps the recall line of the other place’s switch by choice after it', () => {
    const { commands } = doublePlayed(
      '|move|p2a: Tyranitar|Waterfall|p1a: Dugtrio',
      '|-damage|p1a: Dugtrio|60/100',
      BUTTON,
      '|switch|p1a: Blissey|Blissey, F|100/100',
      '|turn|2',
      '|switch|p1b: Snorlax|Snorlax, M|100/100',
    )
    const recalls = commands.filter(({ command }) => command === 'SC_RECALL_MSG')
    expect(recalls.map(({ args }) => args[1])).toEqual([41])
  })
})

// Scene: the player's Dragonite holds the Button in a live single. Its block has played when the
// player picks who comes in, so the switch may not change it (#177).
describe('an Eject Button in live play', () => {
  it('keeps the block of the item’s end as the switch arrives', () => {
    const { game, script, request } = startedBattle({
      p1: [
        setOf('Dragonite', ['Splash'], { ability: 'Inner Focus', item: 'Eject Button' }),
        setOf('Snorlax', ['Splash'], { ability: 'Thick Fat' }),
      ],
      p2: [setOf('Tyranitar', ['Tackle'], { ability: 'Unnerve' })],
    })
    const start = liveStart(script, request, NUMBERS, 'battle-gen5customgame-1')
    let played: readonly Gen5Block[] = buildLiveReplay(script, NUMBERS, start).blocks
    const [hit = [], out = []] = ['move 1', 'switch 2'].map((mine) => {
      game.battle.choose('p1', mine)
      game.battle.choose('p2', 'move 1')
      game.battle.sendUpdates()
      const next = buildLiveReplay(buildBattleScript(game.live.p1.log, 'p1'), NUMBERS, start).blocks
      const fresh = newBlocks(played, next)
      played = next
      return fresh.flatMap(({ commands }) => commands)
    })
    expect(hit).toEqual(expect.arrayContaining([used(40), said(LINES.ejectButton, 40)]))
    expect(hit.map(({ command }) => command)).not.toContain('SC_RECALL')
    expect(out.map(({ command }) => command)).not.toContain('SC_RECALL_MSG')
    expect(out).toEqual(expect.arrayContaining(gone(40, 'Eject Button')))
  })
})

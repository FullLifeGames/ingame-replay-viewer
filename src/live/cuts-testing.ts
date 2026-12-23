// A test replay as the messages of a running battle: what the battle script and Black 2's blocks
// hold after a part is the start of the whole battle's. A battle builds once per part, so two spec
// files share the test replays and two workers run them.
import { describe, expect, it } from 'vitest'

import { buildGen5Replay, PLAYED_GENS } from '../gen5/backend/replay'
import { REPLAY_NUMBERS } from '../gen5/backend/replay.fixtures'
import { buildBattleScript } from '../script/build'
import type { BattleScript } from '../script/events'
import { DOUBLES_REPLAYS, REPLAYS } from '../script/testing'
import { NO_BATTLE, receive } from './battle'
import type { LiveBattle } from './battle'
import { isStart, partsOf, textsOf } from './testing'

// A log from before the server wrote the time (#227's Gen 7 double) has its spacers alone.
const messagesOf = (log: string): string[] =>
  log.includes('\n|t:|') ? partsOf(log) : log.split(/\n(?=\|\n)/)

/** The battle after each message. */
function battlesOf(messages: readonly string[]): LiveBattle[] {
  let battle = NO_BATTLE
  return messages.map((message) => (battle = receive(battle, message)))
}

/** What Black 2 plays of a battle, block by block. */
const blocksOf = (script: BattleScript, id: string): string[] =>
  textsOf(
    buildGen5Replay(script, REPLAY_NUMBERS, id).blocks.map(({ commands, print }) => [
      commands,
      print,
    ]),
  )

/** The fields that hold a line's number, which the room's lines move. */
const LINE_NUMBERS = ['line', 'folded']

/** The events without their lines' numbers. */
const unnumbered = ({ events }: BattleScript): string =>
  JSON.stringify(events, (key, value: unknown) => (LINE_NUMBERS.includes(key) ? 0 : value))

/** The specs of the battles cut after each part: the tournaments' test replays or all others. */
export const describeCuts = (group: 'tournament' | 'other') => {
  const replays = [...REPLAYS, ...DOUBLES_REPLAYS].filter(
    ({ id }) => id.startsWith('smogtours-') === (group === 'tournament'),
  )
  describe.each(replays)('the running battle of $id', ({ id, log }) => {
    const parts = messagesOf(log)
    const battles = battlesOf(parts)
    const whole = buildBattleScript(battles.at(-1)?.log ?? '')
    const inBlackTwo = whole.doubles === undefined && PLAYED_GENS.includes(whole.gen)

    it('holds each event of the replay', () => {
      expect(unnumbered(whole)).toEqual(unnumbered(buildBattleScript(log)))
    })

    it('after each part is the start of the whole battle', { timeout: 60_000 }, () => {
      const events = textsOf(whole.events)
      const dropped = textsOf(whole.dropped)
      const blocks = inBlackTwo ? blocksOf(whole, id) : []
      expect(parts.length).toBeGreaterThan(2)
      const wrong = battles.filter((battle) => {
        const script = buildBattleScript(battle.log)
        const fits =
          isStart(textsOf(script.events), events) && isStart(textsOf(script.dropped), dropped)
        return !fits || (inBlackTwo && !isStart(blocksOf(script, id), blocks))
      })
      expect(wrong.map((battle) => battles.indexOf(battle))).toEqual([])
    })

    it.runIf(inBlackTwo)(
      'has other blocks after a cut inside some part',
      { timeout: 60_000 },
      () => {
        const blocks = blocksOf(whole, id)
        const lines = battles.at(-1)?.log.split('\n') ?? []
        const insides = lines.flatMap((line, at) =>
          line.startsWith('|move|') ? [lines.slice(0, at + 1).join('\n')] : [],
        )
        expect(
          insides.some((inside) => !isStart(blocksOf(buildBattleScript(inside), id), blocks)),
        ).toBe(true)
      },
    )
  })
}

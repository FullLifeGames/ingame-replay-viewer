import { describe, expect, it } from 'vitest'

import { blockTurns } from '../src/gen5/backend/block-turns'
import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { uncast } from './gen5-moment-cast'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'
import { POSE_TURNS } from './gen5-scenery-turns'

const LOG = handLog('', POSE_TURNS)
const LINES = LOG.split('\n')

// Scene: what no test replay holds at once (#273): a picture is taken in the rain, in front of a
// Substitute, while a Pokémon is in the air.
describe('the turns of the pose', () => {
  const script = buildBattleScript(LOG)
  const replay = buildGen5Replay(script, ROOMY, 'gen5ou-2718717830')
  const turns = blockTurns(script, replay.blocks)
  const turnOf = (text: string) => {
    const line = LINES.indexOf(text)
    expect(line, text).toBeGreaterThan(0)
    return turns[replay.blocks.findIndex(({ lines }) => lines.includes(line))]
  }

  it('bring the rain and a Substitute, then another and the flight, then the hit', () => {
    expect(turnOf('|-weather|RainDance')).toBe(1)
    expect(turnOf('|-start|p1a: Dragonite|Substitute')).toBe(1)
    expect(turnOf('|-start|p2a: Starmie|Substitute')).toBe(2)
    expect(turnOf('|-prepare|p1a: Dragonite|Fly')).toBe(2)
    expect(turnOf('|move|p1a: Dragonite|Fly|p2a: Starmie|[from] lockedmove')).toBe(3)
    expect(LINES.filter((line) => line.startsWith('|-weather|RainDance'))).toHaveLength(4)
  })

  it('use moves and abilities each Pokémon has in Gen 5, and list nothing as unplayed', async () => {
    expect(await uncast(POSE_TURNS)).toEqual([])
    const turn = LINES.indexOf('|turn|1')
    const unplayed = replay.fallbacks.filter(
      (one) => one.line >= turn && !('event' in one && one.event === 'weather'),
    )
    expect(unplayed).toEqual([])
  })
})

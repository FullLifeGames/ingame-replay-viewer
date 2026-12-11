import { describe, expect, it } from 'vitest'

import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readMomentOptions } from './gen5-moment-args'
import { uncast } from './gen5-moment-cast'
import { handLog } from './gen5-moment-hits'
import { PLAYS_TURNS } from './gen5-moment-plays'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'

const LOG = handLog('', PLAYS_TURNS)
const LINES = LOG.split('\n')
/** The line of the scene's log that is `text`. */
const lineOf = (text: string) => {
  const at = LINES.indexOf(text)
  expect(at, text).toBeGreaterThan(0)
  return at
}

// Scene: what #195 plays and the earlier scenes do not show: Solar Power's damage in Drought's sun,
// an asleep Starmie's Sleep Talk calling Recover, Outrage's fatigue confusion, U-turn under
// Pursuit with the user surviving, and a charge turn, which the game's table lists by name.
describe('the plays turns', () => {
  const replay = buildGen5Replay(buildBattleScript(LOG), ROOMY, 'gen5ou-2718717830')
  const namesOf = (text: string) =>
    (replay.blocks.find((block) => block.lines.includes(lineOf(text)))?.commands ?? []).map(
      (one) => one.command,
    )

  it('bring their own start', () => {
    expect(LOG.startsWith('|gametype|singles\n')).toBe(true)
    expect(replay.trainers).toEqual({ player: 'Mara', opponent: 'Viktor' })
  })

  it('use moves and abilities each Pokémon has in Gen 5', async () => {
    // The cast check reads a weather line's first field as the holder: Drought's line is checked as
    // the ability line it comes with.
    const lines = PLAYS_TURNS.map((line) =>
      line.startsWith('|-weather|') && line.includes('[from] ability: Drought')
        ? '|-ability|p2a: Ninetales|Drought'
        : line,
    )
    expect(lines).not.toEqual(PLAYS_TURNS)
    expect(await uncast(lines)).toEqual([])
  })

  it('list the charge turn alone as unplayed', () => {
    const turn = lineOf('|turn|1')
    const listed = replay.fallbacks.filter((one) => one.line >= turn && one.kind !== 'name')
    const unplayed = listed.filter(
      (one) => one.kind !== 'line' || !('event' in one) || one.event !== 'weather',
    )
    expect(unplayed).toEqual([
      expect.objectContaining({ line: lineOf('|move|p2a: Weavile|Dig||[still]') }),
      expect.objectContaining({ line: lineOf('|-prepare|p2a: Weavile|Dig') }),
    ])
  })

  it.each([
    ['|-damage|p1a: Charizard|88/100|[from] ability: Solar Power', 'SC_OP_SUBTRACT_HP'],
    ['|-heal|p1a: Starmie|95/100 slp', 'SC_OP_ADD_HP'],
    ['|-start|p1a: Dragonite|confusion|[fatigue]', 'SC_OP_SET_CONDITION'],
    ['|-activate|p1a: Scizor|move: Pursuit', 'SC_MSG_SET'],
  ])('play %s with %s', (text, command) => {
    expect(namesOf(text)).toContain(command)
  })
})

// Scene: the moment script plays the scene beside --replay, whose test replay gives the
// background.
it('plays beside --replay alone', () => {
  const run = ['--replay', 'gen5ou-2718717830', '--scene', 'plays']
  expect(readMomentOptions(run, 0)).toMatchObject({
    team: { from: 'replay', id: 'gen5ou-2718717830', turns: PLAYS_TURNS },
    label: 'nosave-direct-gen5ou-2718717830-plays',
  })
  expect(() => readMomentOptions(['--scene', 'plays'], 0)).toThrow(
    '--scene plays brings its own start and takes its background from a test replay: give it --replay <id>.',
  )
})

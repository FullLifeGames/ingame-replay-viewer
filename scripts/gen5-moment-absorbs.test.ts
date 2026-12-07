import { describe, expect, it } from 'vitest'

import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readMomentOptions } from './gen5-moment-args'
import { ABSORBS_TURNS } from './gen5-moment-absorbs'
import { uncast } from './gen5-moment-cast'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'

const LOG = handLog('', ABSORBS_TURNS)
const LINES = LOG.split('\n')
/** The line of the scene's log that is `text`. */
const lineOf = (text: string) => {
  const at = LINES.indexOf(text)
  expect(at, text).toBeGreaterThan(0)
  return at
}
const { constants } = ROOMY.battle

// Scene: #142's criterion 7 in one scene with teams of its own: Dragonite, Throh and Breloom on
// the near side meet Gastrodon, Zebstrika, Manectric, Azumarill, Heatran and Muk, each with the
// ability that takes a move in or holds its item.
describe('the absorbs turns', () => {
  const replay = buildGen5Replay(buildBattleScript(LOG), ROOMY, 'gen5ou-2718717830')
  const commandsOf = (text: string) =>
    replay.blocks.find((block) => block.lines.includes(lineOf(text)))?.commands ?? []
  const namesOf = (text: string) => commandsOf(text).map((one) => one.command)

  it('bring their own start, so the test replay gives the background alone', () => {
    expect(LOG.startsWith('|gametype|singles\n')).toBe(true)
    expect(replay.trainers).toEqual({ player: 'Mira', opponent: 'Teo' })
  })

  it('use moves and abilities each Pokémon has in Gen 5', async () => {
    expect(await uncast(ABSORBS_TURNS)).toEqual([])
  })

  it('list no event that plays in part or not at all', () => {
    expect(replay.fallbacks.filter((one) => 'event' in one)).toEqual([])
  })

  it.each([
    '|-ability|p2a: Gastrodon|Storm Drain|boost',
    '|-ability|p2a: Zebstrika|Motor Drive|boost',
    '|-ability|p2a: Manectric|Lightning Rod|boost',
    '|-ability|p2a: Azumarill|Sap Sipper|boost',
    '|-start|p2a: Heatran|ability: Flash Fire',
    '|-activate|p2a: Muk|ability: Sticky Hold',
  ])('play %s in its pop-up', (text) => {
    expect(namesOf(text)).toContain('SC_ABILITY_POPUP_IN')
  })

  it.each(['|drag|p2a: Zebstrika|Zebstrika, F|100/100', '|drag|p2a: Muk|Muk, F|100/100'])(
    'play the drag %s with its send-out',
    (text) => {
      expect(namesOf(text)).toContain('SC_SEND_OUT')
    },
  )

  it.each([
    ['|-activate|p2a: Heatran|move: Substitute|[damage]', constants.TYPE_EFFECTIVENESS_QUARTER],
    ['|-end|p2a: Heatran|Substitute', constants.TYPE_EFFECTIVENESS_QUADRUPLE],
  ])('hit the doll at %s by the Gen 5 type chart', (text, degree) => {
    const effect = commandsOf(text).find((one) => one.command === 'SC_DAMAGE_EFFECT')
    expect(effect?.args[1]).toBe(degree)
  })
})

// Scene: the moment script plays the scene beside --replay, whose test replay gives the
// background.
it('plays beside --replay alone', () => {
  const run = ['--replay', 'gen5ou-2718717830', '--scene', 'absorbs']
  expect(readMomentOptions(run, 0)).toMatchObject({
    team: { from: 'replay', id: 'gen5ou-2718717830', turns: ABSORBS_TURNS },
    label: 'nosave-direct-gen5ou-2718717830-absorbs',
  })
  expect(() => readMomentOptions(['--scene', 'absorbs'], 0)).toThrow(
    '--scene absorbs brings its own start and takes its background from a test replay: give it --replay <id>.',
  )
})

import { describe, expect, it } from 'vitest'

import { writeScript } from '../src/gen5/backend/moves'
import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readMomentOptions } from './gen5-moment-args'
import { uncast } from './gen5-moment-cast'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'
import { STATUSES_TURNS } from './gen5-moment-statuses'

const LOG = handLog('', STATUSES_TURNS)
const LINES = LOG.split('\n')
const SCRIPT = buildBattleScript(LOG)
const REPLAY = buildGen5Replay(SCRIPT, ROOMY, 'gen5vgc2013-2715845058')
const blockOf = (text: string) => {
  const at = LINES.indexOf(text)
  expect(at, text).toBeGreaterThan(0)
  return REPLAY.blocks.find((one) => one.lines.includes(at))
}
/** The commands of the block that shows the line of the log that is `text`. */
const commandsAt = (text: string) => (blockOf(text)?.commands ?? []).map((one) => one.command)

// Scene: the statuses scene of the moment script (#224): a double of 8 turns with teams of its
// own that holds each way an ability gives a status in Gen 5.
describe('the statuses turns', () => {
  it('bring their own start, a double between two trainers', () => {
    expect(REPLAY.style).toBe('double')
    expect(REPLAY.trainers).toEqual({ player: 'Ines', opponent: 'Oskar' })
    expect(LINES.filter((line) => line.startsWith('|turn|'))).toHaveLength(8)
  })

  it('use moves and abilities each Pokémon has in Gen 5', async () => {
    expect(await uncast(STATUSES_TURNS)).toEqual([])
  })

  it('list no event that plays in part or not at all', () => {
    expect(REPLAY.fallbacks.filter((one) => 'event' in one)).toEqual([])
    expect(writeScript(SCRIPT, ROOMY).fallbacks.filter((one) => 'event' in one)).toEqual([])
  })

  it('show every event after the leads in a block', () => {
    const first = LINES.indexOf('|turn|1')
    const shown = new Set(REPLAY.blocks.flatMap((block) => block.lines))
    const lost = SCRIPT.events.filter(
      (event) => event.kind !== 'turn' && event.line > first && !shown.has(event.line),
    )
    expect(lost.map((event) => LINES[event.line])).toEqual([])
  })

  it.each([
    '|-status|p1a: Conkeldurr|brn|[from] ability: Flame Body|[of] p2a: Volcarona',
    '|-status|p1b: Infernape|par|[from] ability: Static|[of] p2b: Ampharos',
    '|-status|p2a: Volcarona|psn|[from] ability: Poison Touch|[of] p1b: Muk',
    '|-activate|p2b: Umbreon|ability: Synchronize',
    '|-activate|p2b: Mew|ability: Synchronize',
    '|-status|p1a: Cinccino|brn|[from] ability: Flame Body|[of] p2a: Volcarona',
    '|-status|p2b: Scizor|par|[from] ability: Effect Spore|[of] p2a: Amoonguss',
  ])('open a pop-up for %s', (text) => {
    expect(commandsAt(text)).toContain('SC_ABILITY_POPUP_IN')
  })

  it('cure the berry’s paralysis before the pop-up closes', () => {
    const names = commandsAt('|-curestatus|p1a: Cinccino|par|[msg]')
    const cure = names.indexOf('SC_OP_CURE_CONDITION')
    expect(cure).toBeGreaterThanOrEqual(0)
    expect(names.indexOf('SC_ABILITY_POPUP_OUT', cure)).toBeGreaterThan(cure)
  })

  // The hits of Tail Slap stand around the burn that the first one brought.
  it('play the burn between the two hits', () => {
    const block = blockOf('|-hitcount|p2a: Volcarona|2')
    const names = (block?.commands ?? []).map((one) => one.command)
    const hits = names.flatMap((name, at) => (name === 'SC_DAMAGE_PLURAL' ? [at] : []))
    expect(hits).toHaveLength(2)
    const burn = names.indexOf('SC_OP_SET_CONDITION')
    expect(burn).toBeGreaterThan(hits[0] ?? Infinity)
    expect(burn).toBeLessThan(hits[1] ?? 0)
  })
})

// Scene: the moment script plays the scene beside --replay, which gives the background alone, in a
// double.
it('plays beside --replay with --battle double', () => {
  const run = ['--replay', 'gen5vgc2013-2715845058', '--scene', 'statuses', '--battle', 'double']
  expect(readMomentOptions(run, 0)).toMatchObject({
    team: { from: 'replay', turns: STATUSES_TURNS, battle: 'double' },
    label: 'nosave-direct-gen5vgc2013-2715845058-statuses-double',
  })
})

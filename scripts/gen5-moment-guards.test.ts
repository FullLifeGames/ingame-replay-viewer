import { describe, expect, it } from 'vitest'

import { writeScript } from '../src/gen5/backend/moves'
import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readMomentOptions } from './gen5-moment-args'
import { uncast } from './gen5-moment-cast'
import { GUARDS_TURNS } from './gen5-moment-guards'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'

const LOG = handLog('', GUARDS_TURNS)
const LINES = LOG.split('\n')
const SCRIPT = buildBattleScript(LOG)
const REPLAY = buildGen5Replay(SCRIPT, ROOMY, 'gen5vgc2013-2715845058')

const lineOf = (text: string) => {
  const at = LINES.indexOf(text)
  expect(at, text).toBeGreaterThan(0)
  return at
}
/** The place in the replay of the block that shows the line of the log that is `text`. */
const blockAt = (text: string) => {
  const at = lineOf(text)
  return REPLAY.blocks.findIndex((one) => one.lines.includes(at))
}
/** The commands of the blocks from the one that shows `from` to the one that shows `to`. */
const commands = (from: string, to = from) =>
  REPLAY.blocks
    .slice(blockAt(from), blockAt(to) + 1)
    .flatMap((block) => block.commands.map((one) => one.command))
const count = (names: readonly string[], name: string) => names.filter((one) => one === name).length
const POPUPS = new Set(['SC_ABILITY_POPUP_IN', 'SC_ABILITY_POPUP_OUT'])

// Scene: the guards scene of the moment script (#225): a double of 9 turns with teams of its own
// that holds each sequence of Black 2's doubles that the issue adds.
describe('the guards turns', () => {
  it('bring their own start, a double between two trainers', () => {
    expect(REPLAY.style).toBe('double')
    expect(REPLAY.trainers).toEqual({ player: 'Mara', opponent: 'Henrik' })
    expect(LINES.filter((line) => line.startsWith('|turn|'))).toHaveLength(9)
  })

  it('use moves and abilities each Pokémon has in Gen 5', async () => {
    expect(await uncast(GUARDS_TURNS)).toEqual([])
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

  it('hold 39 blocks', () => {
    expect(REPLAY.blocks).toHaveLength(39)
  })
})

describe('the sequences of the guards turns', () => {
  it('guard the far side from Rock Slide with no look', () => {
    const slide = '|move|p1b: Rhyperior|Rock Slide|p2b: Slowking|[spread] '
    expect(commands(slide)).not.toContain('SC_MOVE_ANIM')
    expect(commands('|-activate|p2a: Mienshao|move: Wide Guard')).toContain('SC_MSG_SET')
    expect(commands('|-activate|p2b: Slowking|move: Wide Guard')).toContain('SC_MSG_SET')
  })

  it('make drowsy by Yawn, then put to sleep and wake by a Lum Berry', () => {
    expect(commands('|-start|p1b: Rhyperior|move: Yawn|[of] p2b: Slowking')).toContain('SC_MSG_SET')
    const sleep = commands('|-status|p1b: Rhyperior|slp', '|-curestatus|p1b: Rhyperior|slp|[msg]')
    expect(sleep).toContain('SC_OP_SET_CONDITION')
    expect(sleep).toContain('SC_OP_CURE_CONDITION')
  })

  it('take a foe up with Sky Drop and bring both back', () => {
    const up = commands('|-prepare|p1a: Aerodactyl|Sky Drop|p2a: Mienshao')
    expect(count(up, 'SC_SET_MON_VISIBLE')).toBe(2)
    const down = commands(
      '|move|p1a: Aerodactyl|Sky Drop|p2a: Mienshao|[from] lockedmove',
      '|-end|p2a: Mienshao|Sky Drop',
    )
    expect(count(down, 'SC_SET_MON_VISIBLE')).toBe(2)
  })

  it('end a confusion by a Persim Berry', () => {
    const end = commands('|-end|p1a: Aerodactyl|confusion')
    expect(end).toContain('SC_OP_CURE_MOVE_CONDITION')
    expect(end).toContain('SC_OP_SET_ITEM')
  })

  // The user's ally takes its hit, then the foes' doll, then the other foe.
  it('hit an ally, a doll and a foe with Earthquake', () => {
    const quake = commands('|move|p1b: Rhyperior|Earthquake|p2a: Mienshao|[spread] p1a,p2a,p2b')
    const hits = quake.filter((name) => ['SC_DAMAGE_PLURAL', 'SC_DAMAGE_EFFECT'].includes(name))
    expect(hits).toEqual(['SC_DAMAGE_PLURAL', 'SC_DAMAGE_EFFECT', 'SC_DAMAGE_PLURAL'])
  })

  it.each([
    [
      'Lightning Rod',
      '|move|p1b: Rhyperior|Thunderbolt|p2a: Marowak',
      '|-activate|p2a: Marowak|ability: Lightning Rod',
      '|-immune|p2a: Marowak',
    ],
    [
      'Storm Drain',
      '|move|p2b: Slowking|Water Pulse|p2a: Gastrodon',
      '|-activate|p2a: Gastrodon|ability: Storm Drain',
      '|-boost|p2a: Gastrodon|spa|1',
    ],
  ])('draw a move to %s with no look', (_name, move, draw, end) => {
    const names = commands(move, end)
    expect(names).not.toContain('SC_MOVE_ANIM')
    expect(commands(draw)).toContain('SC_ABILITY_POPUP_IN')
  })

  it('send the turn’s check before Tailwind’s end while Perish Song counts', () => {
    const end = commands('|-start|p1b: Rhyperior|perish2', '|-sideend|p1: Mara|move: Tailwind')
    const check = end.indexOf('SC_OP_CONDITION_TURN_CHECK')
    expect(check).toBeGreaterThanOrEqual(0)
    expect(check).toBeLessThan(end.indexOf('SC_MSG_STD'))
  })

  it('send the holder of an Eject Button out', () => {
    const use = commands('|-enditem|p1a: Snorlax|Eject Button')
    expect(use).toContain('SC_USE_HELD_ITEM')
    const leave = commands('|switch|p1a: Masquerain|Masquerain, M|100/100')
    expect(leave).toContain('SC_OP_SET_ITEM')
  })

  it('raise by Defiant inside Intimidate’s pop-up', () => {
    const run = commands(
      '|-ability|p1a: Masquerain|Intimidate|boost',
      '|-unboost|p2b: Slowking|atk|1',
    ).filter((name) => POPUPS.has(name))
    expect(run).toEqual([
      'SC_ABILITY_POPUP_IN',
      'SC_ABILITY_POPUP_IN',
      'SC_ABILITY_POPUP_OUT',
      'SC_ABILITY_POPUP_OUT',
    ])
  })

  it('eat the Sitrus Berry with Bug Bite', () => {
    const eaten = commands(
      '|-enditem|p2a: Gastrodon|Sitrus Berry|[from] stealeat|[move] Bug Bite|[of] p1a: Masquerain',
      '|-heal|p1a: Masquerain|98/100|[from] item: Sitrus Berry',
    )
    expect(eaten).toContain('SC_OP_SET_ITEM')
    expect(eaten).toContain('SC_USE_HELD_ITEM')
  })

  it('faint two Pokémon at the end of Perish Song', () => {
    const end = commands('|-start|p1b: Rhyperior|perish0', '|faint|p2b: Slowking')
    expect(count(end, 'SC_FAINT')).toBe(2)
  })
})

// Scene: the moment script plays the scene beside --replay, which gives the background alone, in a
// double.
it('plays beside --replay with --battle double', () => {
  const run = ['--replay', 'gen5vgc2013-2715845058', '--scene', 'guards', '--battle', 'double']
  expect(readMomentOptions(run, 0)).toMatchObject({
    team: { from: 'replay', turns: GUARDS_TURNS, battle: 'double' },
    label: 'nosave-direct-gen5vgc2013-2715845058-guards-double',
  })
})

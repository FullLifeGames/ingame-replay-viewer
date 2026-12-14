import { describe, expect, it } from 'vitest'

import { clientOf, monIdOf, partyOrder } from '../src/gen5/backend/slots'
import { writeScript } from '../src/gen5/backend/moves'
import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readMomentOptions } from './gen5-moment-args'
import { uncast } from './gen5-moment-cast'
import { DOUBLES_TEAMS, DOUBLES_TURNS } from './gen5-moment-doubles'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'

const LOG = handLog('', DOUBLES_TURNS)
const LINES = LOG.split('\n')
const SCRIPT = buildBattleScript(LOG)
const REPLAY = buildGen5Replay(SCRIPT, ROOMY, 'gen5vgc2013-2715845058')
/** The commands of the block that shows the line of the log that is `text`. */
function commandsAt(text: string): string[] {
  const at = LINES.indexOf(text)
  expect(at, text).toBeGreaterThan(0)
  const block = REPLAY.blocks.find((one) => one.lines.includes(at))
  return (block?.commands ?? []).map((command) => command.command)
}

// Scene: the doubles scene of the moment script (#202): a double of 11 turns with teams of its own,
// written as Showdown's simulator logs it at the Gen 5 pin, that holds what the Gen 5 doubles
// replays hold most: Trick Room and Tailwind, each with its end, Rage Powder, a Gem on a spread
// move that one target avoids, a Focus Sash, a resist berry, Flame Orb, Sturdy with Berry Juice, a
// Chesto Berry after Rest, Download, Ally Switch with a move after it, a multi-hit knock-out and
// Destiny Bond.
describe('the doubles turns', () => {
  it('bring their own start, a double between two trainers', () => {
    expect(LOG.startsWith('|gametype|doubles\n')).toBe(true)
    expect(REPLAY.style).toBe('double')
    expect(REPLAY.trainers).toEqual({ player: 'Ines', opponent: 'Oskar' })
  })

  it('last at most 12 turns', () => {
    const turns = LINES.filter((line) => line.startsWith('|turn|'))
    expect(turns.length).toBeLessThanOrEqual(12)
  })

  it('use moves and abilities each Pokémon has in Gen 5', async () => {
    expect(await uncast(DOUBLES_TURNS)).toEqual([])
  })

  it('list no event that plays in part or not at all', () => {
    expect(REPLAY.fallbacks.filter((one) => 'event' in one)).toEqual([])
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
    ['|-fieldstart|move: Trick Room|[of] p1a: Bronzong', 'SC_OP_ADD_FIELD_EFFECT'],
    ['|-fieldend|move: Trick Room', 'SC_OP_REMOVE_FIELD_EFFECT'],
    ['|-sidestart|p2: Oskar|move: Tailwind', 'SC_MSG_STD'],
    ['|-sideend|p2: Oskar|move: Tailwind', 'SC_MSG_STD'],
    ['|-singleturn|p2b: Amoonguss|move: Rage Powder', 'SC_MSG_SET'],
    ['|-enditem|p1b: Excadrill|Ground Gem|[from] gem|[move] Earthquake', 'SC_USE_HELD_ITEM'],
    ['|-enditem|p2a: Alakazam|Focus Sash', 'SC_USE_HELD_ITEM'],
    ['|-enditem|p2b: Jirachi|Shuca Berry|[weaken]', 'SC_USE_HELD_ITEM'],
    ['|-ability|p2a: Aggron|Sturdy', 'SC_ABILITY_POPUP_IN'],
    ['|-heal|p2a: Aggron|8/100|[from] item: Berry Juice', 'SC_OP_ADD_HP'],
    ['|-status|p1a: Gallade|brn|[from] item: Flame Orb', 'SC_OP_SET_CONDITION'],
    ['|-curestatus|p1b: Snorlax|slp|[msg]', 'SC_OP_CURE_CONDITION'],
    ['|-ability|p2a: Porygon2|Download|boost', 'SC_OP_RAISE_STAT_STAGE'],
    ['|swap|p1a: Gallade|1|[from] move: Ally Switch', 'SC_SWAP_POS'],
    ['|-activate|p1b: Gengar|move: Destiny Bond', 'SC_FAINT'],
  ])('play %s with %s', (text, command) => {
    expect(commandsAt(text)).toContain(command)
  })

  // Gen 5's order of a multi-hit knock-out: the HP drops, the faint with no line, then the
  // effectiveness and count lines and the fainted line (ServerControl_DamageMultiHit).
  it('play the multi-hit knock-out in the game’s order', () => {
    const names = commandsAt('|-hitcount|p2: Whimsicott|2')
    const first = names.indexOf('SC_FAINT')
    expect(names.slice(first - 1)).toEqual([
      'SC_DAMAGE_PLURAL',
      'SC_FAINT',
      'SC_MSG_STD',
      'SC_MSG_STD',
      'SC_MSG_SET',
    ])
    expect(names.filter((name) => name === 'SC_OP_SUBTRACT_HP')).toHaveLength(2)
  })

  it('send SC_FAINT once for each Pokémon that falls, Destiny Bond’s two in one block', () => {
    const sent = REPLAY.blocks.flatMap((block) => block.commands)
    const faints = sent.filter((command) => command.command === 'SC_FAINT')
    expect(faints).toHaveLength(LINES.filter((line) => line.startsWith('|faint|')).length)
    expect(new Set(faints.map((command) => command.args[0])).size).toBe(faints.length)
    const bond = commandsAt('|-activate|p1b: Gengar|move: Destiny Bond')
    expect(bond.filter((name) => name === 'SC_FAINT')).toHaveLength(2)
  })

  // The party order of Black 2 follows the replay's rule: the members sent in come first, in the
  // order they are first sent in, and each send-in swaps its position's entry with the member's
  // (BattleParty_Swap); Ally Switch swaps the first two. By hand from the log: the near party
  // starts as Bronzong, Excadrill, Gallade, Snorlax, Mamoswine, Gengar, the far one as Whimsicott,
  // Amoonguss, Alakazam, Jirachi, Aggron, Porygon2.
  it('end with both parties as the game holds them', () => {
    const { orders } = writeScript(SCRIPT, ROOMY)
    const order = partyOrder(SCRIPT)
    const idsOf = (side: 'near' | 'far', names: readonly string[]) =>
      names.map((name) => {
        const team = DOUBLES_TEAMS[side === 'near' ? 'p1' : 'p2']
        const index = team.findIndex((details) => details.split(',')[0] === name)
        const slot = order[side].indexOf(index)
        return monIdOf(ROOMY.battle.monIds, clientOf(ROOMY.battle.double, side), slot)
      })
    const last = orders.at(-1)
    expect(last?.near).toEqual(
      idsOf('near', ['Mamoswine', 'Bronzong', 'Gengar', 'Gallade', 'Excadrill', 'Snorlax']),
    )
    expect(last?.far).toEqual(
      idsOf('far', ['Alakazam', 'Jirachi', 'Porygon2', 'Amoonguss', 'Whimsicott', 'Aggron']),
    )
  })
})

// Scene: the moment script plays the scene beside --replay, which gives the background alone, in a
// double.
it('plays beside --replay with --battle double', () => {
  const run = ['--replay', 'gen5vgc2013-2715845058', '--scene', 'doubles', '--battle', 'double']
  expect(readMomentOptions(run, 0)).toMatchObject({
    team: {
      from: 'replay',
      id: 'gen5vgc2013-2715845058',
      turns: DOUBLES_TURNS,
      battle: 'double',
    },
    battle: 'double',
    label: 'nosave-direct-gen5vgc2013-2715845058-doubles-double',
  })
  expect(() => readMomentOptions(['--scene', 'doubles'], 0)).toThrow(
    '--scene doubles brings its own start and takes its background from a test replay: give it --replay <id>.',
  )
})

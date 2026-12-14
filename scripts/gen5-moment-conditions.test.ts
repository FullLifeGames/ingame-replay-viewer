import { describe, expect, it } from 'vitest'

import { buildGen5Replay } from '../src/gen5/backend/replay'
import { buildBattleScript } from '../src/script/build'
import { readMomentOptions } from './gen5-moment-args'
import { uncast } from './gen5-moment-cast'
import { CONDITIONS_TURNS } from './gen5-moment-conditions'
import { handLog } from './gen5-moment-hits'
import { ROOMY_NUMBERS as ROOMY } from './gen5-moment-room.fixtures'

const LOG = handLog('', CONDITIONS_TURNS)
const LINES = LOG.split('\n')
/** The line of the scene's log that is `text`. */
const lineOf = (text: string) => {
  const at = LINES.indexOf(text)
  expect(at, text).toBeGreaterThan(0)
  return at
}

// Scene: #162's sequences that none of the four record replays holds (J3 a), in one scene with
// teams of its own: Taunt, Encore and Wrap on the near Snorlax, which then rests and talks in its
// sleep; Leech Seed, several hits, Wish, Mean Look, Perish Song to its faint and Destiny Bond.
describe('the conditions turns', () => {
  const replay = buildGen5Replay(buildBattleScript(LOG), ROOMY, 'gen5ou-2718717830')
  const namesOf = (text: string) =>
    (replay.blocks.find((block) => block.lines.includes(lineOf(text)))?.commands ?? []).map(
      (one) => one.command,
    )

  it('bring their own start', () => {
    expect(LOG.startsWith('|gametype|singles\n')).toBe(true)
    expect(replay.trainers).toEqual({ player: 'Ines', opponent: 'Oskar' })
  })

  it('use moves each Pokémon has in Gen 5', async () => {
    expect(await uncast(CONDITIONS_TURNS)).toEqual([])
  })

  it('list no event that plays in part or not at all', () => {
    expect(replay.fallbacks.filter((one) => 'event' in one)).toEqual([])
  })

  it.each([
    '|-start|p1a: Snorlax|move: Taunt',
    '|-start|p1a: Snorlax|Encore',
    '|-activate|p1a: Snorlax|move: Wrap|[of] p2a: Tentacruel',
    '|-start|p2a: Tentacruel|move: Leech Seed',
    '|-activate|p1a: Jirachi|trapped',
    '|-start|p2a: Politoed|perish3|[silent]',
  ])('set the condition of %s', (text) => {
    expect(namesOf(text)).toContain('SC_OP_SET_CONDITION')
  })

  it.each([
    ['|-damage|p1a: Snorlax|88/100|[from] move: Wrap|[partiallytrapped]', 'SC_EFFECT_BY_POS'],
    [
      '|-damage|p2a: Tentacruel|8/100|[from] Leech Seed|[of] p1a: Ferrothorn',
      'SC_EFFECT_BETWEEN_POS',
    ],
    ['|-heal|p1a: Jirachi|100/100|[from] move: Wish|[wisher] Jirachi', 'SC_EFFECT_BY_POS'],
    ['|move|p1a: Snorlax|Earthquake|p2a: Tentacruel|[from] move: Sleep Talk', 'SC_MOVE_ANIM'],
    ['|-hitcount|p1a: Ferrothorn|3', 'SC_DAMAGE_PLURAL'],
    ['|-hitcount|p1a: Jirachi|2', 'SC_DAMAGE_PLURAL'],
    ['|-start|p2a: Politoed|perish0', 'SC_FAINT'],
    ['|switch|p2a: Politoed|Politoed, M|100/100', 'SC_OP_CURE_MON_DEPENDENT_CONDITIONS'],
    ['|switch|p2a: Politoed|Politoed, M|100/100', 'SC_OP_REMOVE_FIELD_EFFECT_DEPEND_MON'],
    ['|-activate|p1a: Gengar|move: Destiny Bond', 'SC_FAINT'],
    ['|faint|p2a: Cloyster', 'SC_FAINT'],
  ])('play %s with %s', (text, command) => {
    expect(namesOf(text)).toContain(command)
  })

  it.each([
    '|-singlemove|p1a: Gengar|Destiny Bond',
    '|-fieldactivate|move: Perish Song',
    '|-start|p2a: Politoed|perish1',
    '|-end|p1a: Snorlax|move: Taunt',
    '|-end|p1a: Snorlax|Encore',
    '|-end|p1a: Snorlax|Wrap|[partiallytrapped]',
  ])('say %s in a line of the game', (text) => {
    const said = namesOf(text).filter((name) => name === 'SC_MSG_SET' || name === 'SC_MSG_STD')
    expect(said).not.toEqual([])
  })
})

// Scene: Destiny Bond in Gen 5's order (#202): the target's faint stands before the line of the
// bond, as a Gen 5 log writes it, and each Pokémon of the three that fall gets one SC_FAINT.
describe('the Destiny Bond turn', () => {
  it('writes the target faint before the bond line, as Gen 5 does', () => {
    const bond = CONDITIONS_TURNS.indexOf('|-activate|p1a: Gengar|move: Destiny Bond')
    expect(CONDITIONS_TURNS.slice(bond - 2, bond + 2)).toEqual([
      '|-damage|p1a: Gengar|0 fnt',
      '|faint|p1a: Gengar',
      '|-activate|p1a: Gengar|move: Destiny Bond',
      '|faint|p2a: Cloyster',
    ])
  })

  it('sends one SC_FAINT for each Pokémon that falls', () => {
    const replay = buildGen5Replay(buildBattleScript(LOG), ROOMY, 'gen5ou-2718717830')
    const faints = replay.blocks
      .flatMap((block) => block.commands)
      .filter((one) => one.command === 'SC_FAINT')
    expect(faints).toHaveLength(3)
  })
})

// Scene: the moment script plays the scene beside --replay, whose test replay gives the
// background.
it('plays beside --replay alone', () => {
  const run = ['--replay', 'gen5ou-2718717830', '--scene', 'conditions']
  expect(readMomentOptions(run, 0)).toMatchObject({
    team: { from: 'replay', id: 'gen5ou-2718717830', turns: CONDITIONS_TURNS },
    label: 'nosave-direct-gen5ou-2718717830-conditions',
  })
  expect(() => readMomentOptions(['--scene', 'conditions'], 0)).toThrow(
    '--scene conditions brings its own start and takes its background from a test replay: give it --replay <id>.',
  )
})

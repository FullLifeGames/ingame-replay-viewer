// The primal weathers of Gen 6 and 7 (#227): heavy rain, extremely harsh sunlight and the strong
// winds, in the order and with the lines of the pinned expansion's scripts.
import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, NEXT } from '../../script/testing'
import { moveOf } from '../tables/lookup'
import {
  doublesSceneOf,
  pause,
  plain,
  popUp,
  printWait,
  sceneOf,
  streamOfLog,
  translatedDouble,
} from '../testing'

const gapsOf = (...lines: string[]) =>
  streamOfLog(...lines).fallbacks.filter(({ line }) => line >= NEXT)

const doublesGapsOf = (...lines: string[]) =>
  translatedDouble(...lines).fallbacks.filter(({ line }) => line >= DOUBLES_NEXT)

const GROUDON = '|switch|p1a: Groudon|Groudon-Primal|100/100'
const KYOGRE = '|switch|p2a: Kyogre|Kyogre-Primal|100/100'
const RAYQUAZA = '|switch|p1a: Rayquaza|Rayquaza|100/100'
const SUN = '|-weather|DesolateLand|[from] ability: Desolate Land|[of] p1a: Groudon'
const RAIN = '|-weather|PrimordialSea|[from] ability: Primordial Sea|[of] p2a: Kyogre'
const WINDS = '|-weather|DeltaStream|[from] ability: Delta Stream|[of] p1a: Rayquaza'
const upkeep = (name: string) => `|-weather|${name}|[upkeep]`
const END = '|-weather|none'

const weather = (to: string) => ({ op: 'weather', weather: to })
const anim = (name: string, side = 'near') => ({ op: 'anim', side, anim: name })
const move = (user: string, target: string, name: string) => ({
  op: 'move',
  user,
  target,
  move: moveOf(name).number,
  animTurn: 0,
})
const textsOf = (scene: ReturnType<typeof sceneOf>) =>
  scene.filter((step) => step.op === 'print').map(plain)

describe('a primal weather starts and goes on', () => {
  it.each([
    [
      'the extremely harsh sunlight',
      [GROUDON, SUN, upkeep('DesolateLand')],
      { side: 'near', ability: 'Desolate Land', weather: 'harshSun', anim: 'sunContinues' },
      ['The sunlight turned extremely harsh!', 'The sunlight is strong.'],
    ],
    [
      'the heavy rain',
      [KYOGRE, RAIN, upkeep('PrimordialSea')],
      { side: 'far', ability: 'Primordial Sea', weather: 'heavyRain', anim: 'rainContinues' },
      ['A heavy rain began to fall!', 'Rain continues to fall.'],
    ],
    [
      'the strong winds',
      [RAYQUAZA, WINDS, upkeep('DeltaStream')],
      { side: 'near', ability: 'Delta Stream', weather: 'strongWinds', anim: 'strongWinds' },
      [
        'Mysterious strong winds are protecting Flying-type Pokémon!',
        'The mysterious strong winds blow on regardless!',
      ],
    ],
  ])('%s: pop-up, line and look, then each turn', (_, lines, shown, [starts, goesOn]) => {
    const scene = sceneOf(...lines).map(plain)
    const side = shown.side as 'near' | 'far'
    const from = scene.findIndex((step) => typeof step === 'object' && step.op === 'pause')
    expect(scene.slice(from)).toEqual([
      pause('short', 1),
      popUp(side, shown.ability, true),
      weather(shown.weather),
      printWait('none'),
      starts,
      anim(shown.anim),
      popUp(side, shown.ability, false),
      goesOn,
      anim(shown.anim),
    ])
    expect(gapsOf(...lines)).toEqual([])
  })

  it('puts one primal weather over another with no end between', () => {
    const lines = [GROUDON, SUN, KYOGRE, RAIN]
    const scene = sceneOf(...lines).map(plain)
    const changes = scene.filter((step) => typeof step === 'object' && step.op === 'weather')
    expect(changes).toEqual([weather('harshSun'), weather('heavyRain')])
    expect(textsOf(sceneOf(...lines))).not.toContainEqual(expect.stringContaining('faded'))
    expect(gapsOf(...lines)).toEqual([])
  })

  it('starts the winds of a Mega Rayquaza with its pop-up', () => {
    const lines = [
      RAYQUAZA,
      '|detailschange|p1a: Rayquaza|Rayquaza-Mega',
      '|-mega|p1a: Rayquaza|Rayquaza|',
      WINDS,
    ]
    const scene = sceneOf(...lines).map(plain)
    expect(scene.slice(-7)).toEqual([
      pause('short', 1),
      popUp('near', 'Delta Stream', true),
      weather('strongWinds'),
      printWait('none'),
      'Mysterious strong winds are protecting Flying-type Pokémon!',
      anim('strongWinds'),
      popUp('near', 'Delta Stream', false),
    ])
    expect(gapsOf(...lines)).toEqual([])
  })
})

describe('a primal weather ends', () => {
  const DUGTRIO = '|switch|p1a: Dugtrio|Dugtrio, M|100/100'

  it.each([
    ['extremely harsh sunlight', SUN, 'The extremely harsh sunlight faded!'],
    ['heavy rain', RAIN.replace('p2a: Kyogre', 'p1a: Groudon'), 'The heavy rain has lifted!'],
    [
      'strong winds',
      WINDS.replace('Rayquaza', 'Groudon'),
      'The mysterious strong winds have dissipated!',
    ],
  ])('says the %s goes once its holder is back in its ball', (_, start, ends) => {
    const lines = [GROUDON, start, END, DUGTRIO]
    const after = streamOfLog(...lines).instructions.filter(({ line }) => line >= NEXT + 2)
    expect(after.map(({ line, instruction }) => [line, plain(instruction)])).toEqual([
      [NEXT + 3, 'Groudon, come back!'],
      [NEXT + 3, { op: 'withdraw', side: 'near' }],
      [NEXT + 2, weather('none')],
      [NEXT + 2, printWait('none')],
      [NEXT + 2, ends],
      [NEXT + 3, 'Go! Dugtrio!'],
      [NEXT + 3, { op: 'switchIn', side: 'near', slot: 0, hp: 100, status: 'none' }],
      [NEXT + 3, { op: 'end', outcome: 'unknown' }],
    ])
    expect(gapsOf(...lines)).toEqual([])
  })

  it('leaves the partner of a double where it stands', () => {
    const scene = doublesSceneOf(
      '|switch|p1a: Groudon|Groudon-Primal|100/100',
      SUN,
      END,
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
    )
    expect(scene.slice(-6)).toEqual([
      { op: 'withdraw', side: 'near' },
      weather('none'),
      printWait('none'),
      'The extremely harsh sunlight faded!',
      'Go! Dugtrio!',
      { op: 'switchIn', side: 'near', slot: 0, hp: 100, status: 'none' },
    ])
  })

  it.each([
    ['in the next turn', ['|turn|2']],
    ['right after it', []],
  ])('says the end after its holder fainted, once, with the next one %s', (_, between) => {
    const lines = [GROUDON, SUN, '|faint|p1a: Groudon', END, ...between, DUGTRIO]
    const scene = sceneOf(...lines).map(plain)
    const from = scene.findIndex(
      (step) => typeof step === 'object' && step.op === 'faint' && step.side === 'near',
    )
    expect(scene.slice(from, from + 5)).toEqual([
      { op: 'faint', side: 'near' },
      'Groudon fainted!',
      weather('none'),
      printWait('none'),
      'The extremely harsh sunlight faded!',
    ])
    expect(scene.filter((step) => step === 'The extremely harsh sunlight faded!')).toHaveLength(1)
    expect(gapsOf(...lines)).toEqual([])
  })

  it('says an end with no switch behind it where the log has it', () => {
    const scene = sceneOf(GROUDON, SUN, END, '|turn|2').map(plain)
    expect(scene).toContain('The extremely harsh sunlight faded!')
  })

  it('keeps the sun while a second holder stays in', () => {
    const scene = sceneOf(GROUDON, SUN, upkeep('DesolateLand'), '|turn|2').map(plain)
    expect(scene).not.toContain('The extremely harsh sunlight faded!')
  })
})

describe('a move that a primal weather stops', () => {
  const stopped = (user: string, name: string, by: string) => [
    `|move|${user}|${name}||[still]`,
    `|-fail|${user}|${name}|[from] ${by}`,
  ]

  it.each([
    [
      'the sun evaporates a Water move',
      stopped('p1a: Dugtrio', 'Water Spout', 'Desolate Land'),
      'The Water-type attack evaporated in the extremely harsh sunlight!',
    ],
    [
      'the rain fizzles out a Fire move',
      stopped('p1a: Dugtrio', 'Fire Punch', 'Primordial Sea'),
      'The Fire-type attack fizzled out in the heavy rain!',
    ],
  ])('%s', (_, lines, text) => {
    const scene = doublesSceneOf(...lines)
    expect(scene.slice(1)).toEqual([pause('short', 0), text])
    expect(doublesGapsOf(...lines)).toEqual([])
  })

  it('does not stop a move that does no damage', () => {
    const lines = ['|move|p1a: Dugtrio|Thunder Wave|p2a: Kyogre', '|-status|p2a: Kyogre|par']
    const scene = sceneOf(KYOGRE, RAIN, ...lines)
    expect(textsOf(scene)).toContain('Dugtrio used Thunder Wave!')
    expect(scene.map(plain)).toContainEqual(move('near', 'far', 'Thunder Wave'))
  })

  // `Cmd_setfieldweather` fails the move and then calls BattleScript_FailOnPrimalWeather; the
  // move's own script goes on to its animation, which pauses short on the missed result, and to
  // "But it failed!" (`gMoveWeatherChangeStringIds`).
  it.each([
    ['Rain Dance', 'desolateland', 'The extremely harsh sunlight was not lessened at all!'],
    ['Sunny Day', 'primordialsea', 'There is no relief from this heavy rain!'],
    ['Sandstorm', 'deltastream', 'The mysterious strong winds blow on regardless!'],
  ])('says %s does not change the weather of %s', (name, by, text) => {
    const lines = [
      `|move|p1a: Dugtrio|${name}|p1a: Dugtrio`,
      `|-fail|p1a: Dugtrio|${name}|[from] ${by}`,
    ]
    expect(
      sceneOf(...lines)
        .map(plain)
        .slice(1),
    ).toEqual([pause('short', 0), text, pause('short', 0), 'But it failed!'])
    expect(gapsOf(...lines)).toEqual([])
  })

  it.each([
    ['Drought', 'deltastream', 'The mysterious strong winds blow on regardless!'],
    ['Drizzle', 'desolateland', 'The extremely harsh sunlight was not lessened at all!'],
    ['Drought', 'primordialsea', 'There is no relief from this heavy rain!'],
  ])('shows the pop-up of %s against %s, then the line', (ability, by, text) => {
    const lines = [`|-ability|p1a: Dugtrio|${ability}|[from] ${by}|[fail]`]
    expect(sceneOf(...lines).map(plain)).toEqual([
      popUp('near', ability, true),
      pause('short', 0),
      text,
      popUp('near', ability, false),
    ])
    expect(gapsOf(...lines)).toEqual([])
  })
})

describe('the strong winds weaken a hit', () => {
  const WEAKENED = 'The mysterious strong winds weakened the attack!'
  const spellings = ['|-fieldactivate|Delta Stream', '|-activate||deltastream']
  const ICE_BEAM = '|move|p1a: Dugtrio|Ice Beam|p2a: Tyranitar'
  const HIT = '|-damage|p2a: Tyranitar|60/100'

  it.each(spellings)('says so before the move plays, for %s', (line) => {
    const lines = [ICE_BEAM, line, HIT]
    const scene = sceneOf(...lines).map(plain)
    expect(scene.slice(0, 4)).toEqual([
      'Dugtrio used Ice Beam!',
      pause('short', 0),
      WEAKENED,
      move('near', 'far', 'Ice Beam'),
    ])
    expect(textsOf(sceneOf(...lines)).filter((text) => text === WEAKENED)).toHaveLength(1)
    expect(gapsOf(...lines)).toEqual([])
  })

  it.each(spellings)('says so once for a spread move on two, for %s', (line) => {
    const lines = [
      '|move|p1a: Dugtrio|Rock Slide|p2a: Tyranitar|[spread] p2a,p2b',
      line,
      line,
      '|-damage|p2a: Tyranitar|60/100',
      '|-damage|p2b: Zapdos|40/100',
    ]
    const scene = doublesSceneOf(...lines)
    const at = scene.indexOf(WEAKENED)
    expect(scene.slice(at - 1, at + 2)).toEqual([
      pause('short', 0),
      WEAKENED,
      move('near', 'far', 'Rock Slide'),
    ])
    expect(scene.filter((step) => step === WEAKENED)).toHaveLength(1)
    expect(doublesGapsOf(...lines)).toEqual([])
  })

  it('says so once for the hits of a multi-hit move', () => {
    const lines = [
      '|move|p1a: Dugtrio|Rock Blast|p2a: Tyranitar',
      spellings[0] ?? '',
      HIT,
      spellings[0] ?? '',
      '|-damage|p2a: Tyranitar|40/100',
      '|-hitcount|p2a: Tyranitar|2',
    ]
    expect(textsOf(sceneOf(...lines)).filter((text) => text === WEAKENED)).toHaveLength(1)
  })

  it('says the line of each move', () => {
    const lines = [ICE_BEAM, spellings[0] ?? '', HIT, ICE_BEAM, spellings[0] ?? '', HIT]
    expect(textsOf(sceneOf(...lines)).filter((text) => text === WEAKENED)).toHaveLength(2)
  })

  it('says it where the log has it for a move that plays nothing', () => {
    const scene = sceneOf(`${ICE_BEAM}|[miss]`, spellings[0] ?? '', '|-miss|p1a: Dugtrio').map(
      plain,
    )
    expect(scene.slice(0, 3)).toEqual(['Dugtrio used Ice Beam!', pause('short', 0), WEAKENED])
  })
})

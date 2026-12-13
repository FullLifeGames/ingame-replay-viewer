import { describe, expect, it } from 'vitest'

import { lineNumber } from '../lines'
import { eventsAt, eventsFrom, NEXT, refIn, replayScript, scriptOf } from '../testing'

// Built once, outside the specs' time limit.
const REPLAY_994052 = replayScript('smogtours-gen3ou-994052')
const REPLAY_994086 = replayScript('smogtours-gen3ou-994086')
const REPLAY_994128 = replayScript('smogtours-gen3ou-994128')
const REPLAY_994176 = replayScript('smogtours-gen3ou-994176')

const DUGTRIO = { side: 'near', index: 0 } as const
const TYRANITAR = { side: 'far', index: 0 } as const

describe('the weather rule', () => {
  it('names the rain that ends', () => {
    expect(eventsAt(REPLAY_994052, 224)).toEqual([
      { kind: 'weather', line: 224, weather: 'Rain', phase: 'start' },
    ])
    expect(eventsAt(REPLAY_994052, 226)).toEqual([
      { kind: 'weather', line: 226, weather: 'Rain', phase: 'upkeep' },
    ])
    expect(eventsAt(REPLAY_994052, 272)).toEqual([
      { kind: 'weather', line: 272, weather: 'Rain', phase: 'end' },
    ])
  })

  it('gives Sand Stream as the cause of the sandstorm, and its upkeep phase upkeep', () => {
    expect(eventsAt(REPLAY_994052, 26)).toEqual([
      {
        kind: 'weather',
        line: 26,
        weather: 'Sand',
        phase: 'start',
        cause: { name: 'Sand Stream', kind: 'ability' },
        source: refIn(REPLAY_994052, 'far', 'Tyranitar'),
      },
    ])
    expect(eventsAt(REPLAY_994052, 40)).toEqual([
      { kind: 'weather', line: 40, weather: 'Sand', phase: 'upkeep' },
    ])
  })

  it('refuses weather that ends when none was active', () => {
    expect(() => scriptOf('|-weather|none')).toThrow(
      new RegExp(`^line ${String(lineNumber(NEXT))}: `),
    )
  })
})

describe('the side and field rules', () => {
  it('lays Spikes on a side, and Rapid Spin clears them', () => {
    const claydol = refIn(REPLAY_994052, 'near', 'Claydol')

    expect(eventsAt(REPLAY_994052, 47)).toEqual([
      { kind: 'sideStart', line: 47, side: 'near', condition: { name: 'Spikes' } },
    ])
    expect(eventsAt(REPLAY_994052, 237)).toEqual([
      {
        kind: 'sideEnd',
        line: 237,
        side: 'near',
        condition: { name: 'Spikes' },
        cause: { name: 'Rapid Spin', kind: 'move' },
        source: claydol,
      },
    ])
  })

  it('starts Perish Song silently on both sides, then counts it at the upkeep', () => {
    const script = REPLAY_994176
    const suicune = refIn(script, 'near', 'Suicune')
    const celebi = refIn(script, 'far', 'Celebi')

    expect(eventsFrom(script, 66).slice(0, 3)).toEqual([
      { kind: 'effectStart', line: 66, who: suicune, effect: { name: 'perish3' }, silent: true },
      { kind: 'effectStart', line: 67, who: celebi, effect: { name: 'perish3' }, silent: true },
      { kind: 'fieldActivate', line: 68, effect: { name: 'Perish Song', kind: 'move' } },
    ])
    expect(eventsAt(script, 74)).toEqual([
      { kind: 'effectStart', line: 74, who: celebi, effect: { name: 'perish3' } },
    ])
  })
})

describe('the effect rules of a Pokémon', () => {
  it('starts a Substitute, which takes a hit and then breaks', () => {
    const zapdos = refIn(REPLAY_994052, 'near', 'Zapdos')

    expect(eventsAt(REPLAY_994052, 58)).toEqual([
      { kind: 'effectStart', line: 58, who: zapdos, effect: { name: 'Substitute' } },
    ])
    expect(eventsAt(REPLAY_994052, 71)).toEqual([
      {
        kind: 'effectActivate',
        line: 71,
        who: zapdos,
        effect: { name: 'Substitute' },
        damage: true,
      },
    ])
    expect(eventsAt(REPLAY_994052, 89)).toEqual([
      {
        kind: 'effectEnd',
        line: 89,
        who: refIn(REPLAY_994052, 'near', 'Dugtrio'),
        effect: { name: 'Substitute' },
      },
    ])
  })

  it('shows Splash, which the parser reads as an effect on no Pokémon', () => {
    const script = scriptOf('|move|p1a: Dugtrio|Splash|p1a: Dugtrio', '|-nothing')

    expect(eventsAt(script, NEXT + 1)).toEqual([
      { kind: 'effectActivate', line: NEXT + 1, effect: { name: 'Splash', kind: 'move' } },
    ])
    expect(script.dropped.filter(({ line }) => line >= NEXT)).toEqual([])
  })

  it('shows an effect with an empty ident on no Pokémon', () => {
    expect(eventsAt(scriptOf('|-activate||move: Splash'), NEXT)).toEqual([
      { kind: 'effectActivate', line: NEXT, effect: { name: 'Splash', kind: 'move' } },
    ])
  })

  // Showdown's Trick, `onHit`: `this.add('-activate', source, 'move: Trick', '[of] ' + target)`.
  it("keeps the target of Trick's activation as its source", () => {
    const script = scriptOf('|-activate|p1a: Dugtrio|move: Trick|[of] p2a: Tyranitar')

    expect(script.dropped.filter(({ line }) => line >= NEXT)).toEqual([])
    expect(eventsAt(script, NEXT)).toEqual([
      {
        kind: 'effectActivate',
        line: NEXT,
        who: DUGTRIO,
        effect: { name: 'Trick', kind: 'move' },
        source: TYRANITAR,
      },
    ])
  })

  // Showdown's Protosynthesis and Quark Drive, as Booster Energy starts them (#197).
  it('reads an activation from Booster Energy as an event with its mark', () => {
    const script = scriptOf('|-activate|p1a: Dugtrio|ability: Quark Drive|[fromitem]')

    expect(script.dropped.filter(({ line }) => line >= NEXT)).toEqual([])
    expect(eventsAt(script, NEXT)).toEqual([
      {
        kind: 'effectActivate',
        line: NEXT,
        who: DUGTRIO,
        effect: { name: 'Quark Drive', kind: 'ability' },
        fromItem: true,
      },
    ])
  })

  it("drops Skill Swap's activation, whose abilities no event holds yet", () => {
    const line = '|-activate|p1a: Dugtrio|Skill Swap|Arena Trap|Sand Stream|[of] p2a: Tyranitar'

    expect(scriptOf(line).dropped.at(-1)).toMatchObject({
      line: NEXT,
      reason: 'unsupported',
      detail: 'its mark [ability], which the viewer does not read yet',
    })
  })

  it('keeps the cause of an effect that ends', () => {
    const script = scriptOf(
      '|-start|p1a: Dugtrio|move: Leech Seed',
      '|-end|p1a: Dugtrio|Leech Seed|[from] move: Rapid Spin|[of] p1a: Dugtrio',
    )

    expect(eventsFrom(script, NEXT)).toEqual([
      {
        kind: 'effectStart',
        line: NEXT,
        who: DUGTRIO,
        effect: { name: 'Leech Seed', kind: 'move' },
      },
      {
        kind: 'effectEnd',
        line: NEXT + 1,
        who: DUGTRIO,
        effect: { name: 'Leech Seed' },
        cause: { name: 'Rapid Spin', kind: 'move' },
        source: DUGTRIO,
      },
    ])
  })

  it('starts a partial trap with its trapper, as the parser turns its activation into a start', () => {
    const script = scriptOf('|-activate|p2a: Tyranitar|move: Fire Spin|[of] p1a: Dugtrio')

    expect(eventsAt(script, NEXT)).toEqual([
      {
        kind: 'effectStart',
        line: NEXT,
        who: TYRANITAR,
        effect: { name: 'Fire Spin', kind: 'move' },
        source: DUGTRIO,
      },
    ])
  })

  it('ends a partial trap, and silently when its trapper has left', () => {
    const script = scriptOf(
      '|-end|p2a: Tyranitar|Fire Spin|[partiallytrapped]',
      '|-end|p2a: Tyranitar|Wrap|[partiallytrapped]|[silent]',
    )

    expect(eventsFrom(script, NEXT)).toEqual([
      { kind: 'effectEnd', line: NEXT, who: TYRANITAR, effect: { name: 'Fire Spin' } },
      {
        kind: 'effectEnd',
        line: NEXT + 1,
        who: TYRANITAR,
        effect: { name: 'Wrap' },
        silent: true,
      },
    ])
    expect(script.dropped.filter((drop) => drop.line >= NEXT)).toEqual([])
  })

  it("reads an interrupted Sky Drop's end", () => {
    const script = scriptOf('|-end|p1a: Dugtrio|Sky Drop|[interrupt]')

    expect(eventsFrom(script, NEXT)).toEqual([
      {
        kind: 'effectEnd',
        line: NEXT,
        who: DUGTRIO,
        effect: { name: 'Sky Drop' },
        interrupt: true,
      },
    ])
    expect(script.dropped.filter((drop) => drop.line >= NEXT)).toEqual([])
  })

  it('tightens Focus Punch for the turn', () => {
    const script = REPLAY_994086

    expect(eventsAt(script, 35)).toEqual([
      {
        kind: 'singleTurn',
        line: 35,
        who: refIn(script, 'near', 'Tyranitar'),
        effect: { name: 'Focus Punch', kind: 'move' },
      },
    ])
  })

  it('shows Intimidate with what it did', () => {
    const script = REPLAY_994128

    expect(eventsAt(script, 27)).toEqual([
      {
        kind: 'ability',
        line: 27,
        who: refIn(script, 'near', 'Stantler'),
        ability: 'Intimidate',
        detail: 'boost',
      },
    ])
  })

  it('shows an ability with no detail', () => {
    expect(eventsAt(scriptOf('|-ability|p2a: Tyranitar|Sand Stream'), NEXT)).toEqual([
      { kind: 'ability', line: NEXT, who: TYRANITAR, ability: 'Sand Stream' },
    ])
  })
})

describe('Psych Up and the effects that last until the next move', () => {
  it("copies the target's stat stages to the user", () => {
    const script = scriptOf('|-copyboost|p1a: Dugtrio|p2a: Tyranitar|[from] move: Psych Up')

    expect(script.dropped.filter(({ line }) => line >= NEXT)).toEqual([])
    expect(eventsAt(script, NEXT)).toEqual([
      {
        kind: 'copyBoost',
        line: NEXT,
        who: DUGTRIO,
        from: TYRANITAR,
        cause: { name: 'Psych Up', kind: 'move' },
      },
    ])
  })

  it('reads Destiny Bond, Grudge and Rage as they start', () => {
    const script = scriptOf(
      '|-singlemove|p1a: Dugtrio|Destiny Bond',
      '|-singlemove|p2a: Tyranitar|Grudge',
      '|-singlemove|p2a: Tyranitar|Rage',
    )

    expect(script.dropped.filter(({ line }) => line >= NEXT)).toEqual([])
    expect(eventsFrom(script, NEXT)).toEqual([
      { kind: 'singleMove', line: NEXT, who: DUGTRIO, effect: { name: 'Destiny Bond' } },
      { kind: 'singleMove', line: NEXT + 1, who: TYRANITAR, effect: { name: 'Grudge' } },
      { kind: 'singleMove', line: NEXT + 2, who: TYRANITAR, effect: { name: 'Rage' } },
    ])
  })
})

import { describe, expect, it } from 'vitest'

import {
  backgroundVerdict,
  battleFaults,
  changeVerdict,
  cutVerdict,
  liftVerdict,
  type Look,
  type Moment,
  momentLine,
  type MonNow,
  showdownFaults,
  stopVerdict,
  walkTimes,
  walkVerdict,
} from './gen5-room-scenery-verdict'

// Invented readings: a burnt foe with a raised stat in a sandstorm.
const mon = (species: string, rest: Partial<MonNow> = {}): MonNow => ({
  ...{ species, hp: 100, status: '', stages: {} },
  ...rest,
})
const near = [mon('flygon', { hp: 301 }), mon('ferrothorn', { hp: 290, stages: { def: 1 } })]
const far = [mon('skarmory', { hp: 88, status: 'brn', stages: { atk: 2 } }), mon('lapras')]
const MOMENT: Moment = {
  game: {
    weather: 'sandstorm',
    weatherTurns: 7,
    near,
    far,
    bytes: { 'near 1': 'a0', client: '1' },
  },
  showdown: {
    ...{ turn: 3, weather: 'sandstorm', weatherTurns: 3, conditions: ['near spikes 1'] },
    ...{ near, far },
  },
}
const withGame = (rest: Partial<Moment['game']>): Moment => ({
  ...MOMENT,
  game: { ...MOMENT.game, ...rest },
})
const withPage = (rest: Partial<Moment['showdown']>): Moment => ({
  ...MOMENT,
  showdown: { ...MOMENT.showdown, ...rest },
})
const [burnt, rest] = far as [MonNow, MonNow]

describe('the battle before and after a change of the scenery (#273)', () => {
  it('finds nothing in two equal moments', () => {
    expect(battleFaults(MOMENT, structuredClone(MOMENT))).toEqual([])
    expect(changeVerdict([MOMENT, MOMENT], 'beach', 'beach').ok).toBe(true)
  })

  it.each([
    ['one HP point', withGame({ far: [{ ...burnt, hp: 87 }, rest] }), 'HP 88, then 87'],
    ['a lost status', withGame({ far: [{ ...burnt, status: '' }, rest] }), 'status brn, then none'],
    ['a stage', withGame({ far: [{ ...burnt, stages: { atk: 1 } }, rest] }), 'atk 2, then atk 1'],
    ['the weather', withGame({ weather: '' }), 'weather sandstorm, then '],
    ['a turn of it', withGame({ weatherTurns: 6 }), 'the game: weather turns 7, then 6'],
    [
      'a byte of a Pokémon',
      withGame({ bytes: { ...MOMENT.game.bytes, 'near 1': 'a1' } }),
      'near 1',
    ],
    ['a Pokémon', withGame({ far: [rest] }), 'far skarmory is missing'],
    ['a turn on Showdown', withPage({ turn: 4 }), 'Showdown: turn 3, then 4'],
    ['its weather’s turns', withPage({ weatherTurns: 2 }), 'Showdown: weather turns 3, then 2'],
    ['a side condition', withPage({ conditions: [] }), 'Showdown: sides near spikes 1, then '],
    ['its HP', withPage({ far: [{ ...burnt, hp: 1 }, rest] }), 'Showdown: far skarmory: HP 88'],
  ])('finds %s', (_, after, fault) => {
    const faults = battleFaults(MOMENT, after)
    expect(faults).toHaveLength(1)
    expect(faults[0]).toContain(fault)
  })

  it('misses a scenery that did not change', () => {
    const { ok, saw } = changeVerdict([MOMENT, MOMENT], 'route_19', 'beach')
    expect(ok).toBe(false)
    expect(saw).toBe('the game shows route_19, not beach')
  })
})

describe('the game against Showdown’s page', () => {
  it('takes equal parties, and the weather by its first word', () => {
    expect(showdownFaults(MOMENT)).toEqual([])
    const rain = { ...MOMENT, game: { ...MOMENT.game, weather: 'rain' } }
    const page = { ...MOMENT.showdown, weather: 'raindance' }
    expect(showdownFaults({ ...rain, showdown: page })).toEqual([])
    expect(showdownFaults(rain)).toEqual(['weather: Showdown sandstorm, then rain'])
    expect(showdownFaults(withGame({ weather: '' }))).toHaveLength(1)
  })

  it('finds a Pokémon whose HP or status differs', () => {
    const faults = showdownFaults(withGame({ far: [{ ...burnt, hp: 90, status: '' }, rest] }))
    expect(faults).toEqual([
      'Showdown, then the game: far skarmory: HP 88, then 90',
      'Showdown, then the game: far skarmory: status brn, then none',
    ])
  })

  it('names what a change could have touched', () => {
    expect(momentLine(MOMENT)).toBe(
      'turn 3: near flygon 301; far skarmory 88 brn atk 2; sandstorm (3 turns left); near spikes 1',
    )
  })
})

const look = (at: number, rest: Partial<Look> = {}): Look => ({
  ...{ at, frames: at / 50, tiles: 0, cover: true, walks: true },
  ...{ scenery: 'route_19', changing: false, builds: 4 },
  ...rest,
})
const open = { cover: false, walks: false, scenery: 'beach' }

// Scene: 32 places, of which the run sees the first three.
describe('a whole walk', () => {
  const places = ['a', 'b', 'c']
  const row = places.map((place) => ({ place, hash: `#${place}` }))

  it('passes a picture of its own in each row and on each tile', () => {
    expect(walkVerdict({ places, row, tiles: places })).toEqual({
      ok: true,
      saw: '3 pictures kept, no two alike, each on its tile',
    })
  })

  it('misses a tile without a row, a row without a tile, and two alike', () => {
    const { ok, saw } = walkVerdict({ places, row: row.slice(0, 2), tiles: places })
    expect([ok, saw]).toEqual([false, 'no row keeps the picture of c'])
    expect(walkVerdict({ places, row, tiles: ['a', 'b'] }).saw).toBe('the tile of c is empty')
    const twice = [...row.slice(0, 2), { place: 'c', hash: '#a' }]
    expect(walkVerdict({ places, row: twice, tiles: places }).saw).toBe(
      'c has the picture of another place',
    )
  })

  it('times the walk and its longest gap', () => {
    const looks = [
      look(0, { ...open, tiles: 0 }),
      look(1000),
      look(2500, { tiles: 1 }),
      look(3000, { tiles: 2 }),
      look(4200, { tiles: 3 }),
      look(5000, { ...open, tiles: 3 }),
    ]
    expect(walkTimes(looks)).toBe(
      '3 pictures in 4.0 s and 80 frames, the first after 1.5 s, 1.2 s at most between two',
    )
    expect(walkTimes(looks.slice(0, 4))).toBe('no whole walk was seen')
  })

  it('takes one empty place after a stand in the background, and no second one', () => {
    expect(backgroundVerdict(places, ['a', 'b'], 4)).toEqual({
      ok: true,
      saw: '4 of the page’s timers held back; places without a picture: c',
    })
    expect(backgroundVerdict(places, ['b'], 1)).toEqual({
      ok: false,
      saw: '1 of the page’s timers held back; places without a picture: a, c',
    })
  })

  it('misses a stand in the background that held nothing of the page back', () => {
    expect(backgroundVerdict(places, places, 0)).toEqual({
      ok: false,
      saw: 'nothing of the page was held back: it set no timer',
    })
  })
})

describe('the game after a walk', () => {
  const heard = { ok: true, line: 'loud' }

  it('needs the speed cap and a sound', () => {
    expect(liftVerdict(true, heard)).toEqual({ ok: true, saw: 'the cap is on; loud' })
    expect(liftVerdict(false, heard)).toEqual({ ok: false, saw: 'the cap is off; loud' })
    expect(liftVerdict(true, { ok: false, line: 'still' }).ok).toBe(false)
  })

  it('leaves the sound alone open without a sound device', () => {
    const saw = 'the cap is on; no sound device'
    expect(liftVerdict(true, undefined)).toEqual({ ok: 'open', saw })
    expect(liftVerdict(false, undefined).ok).toBe(false)
  })
})

// Scene: at the second picture Showdown sends the turn.
describe('a walk that a message ends', () => {
  const walk = [look(0, open), look(100), look(600, { tiles: 2 })]
  const message = look(700, { tiles: 2, builds: 5 })
  const ends = [
    look(900, { tiles: 3, builds: 5 }),
    look(1100, { tiles: 3, builds: 5, walks: false, scenery: 'beach' }),
    look(1150, { ...open, tiles: 3, builds: 5 }),
  ]

  it('passes with one picture more, the scenery back, then the cover gone', () => {
    const { ok, saw } = cutVerdict([...walk, message, ...ends], 'beach')
    expect(ok).toBe(true)
    expect(saw).toBe(
      'at picture 2: the turn began 0.4 s and 8 frames after the message, the cover was gone after 0.5 s and 9 frames',
    )
  })

  it('misses a walk that did not end at the message', () => {
    const on = [look(900, { tiles: 3, builds: 5 }), look(1300, { tiles: 4, builds: 5 })]
    const last = { builds: 5, tiles: 4 }
    const { ok, saw } = cutVerdict(
      [...walk, message, ...on, look(1500, { ...open, ...last })],
      'beach',
    )
    expect([ok, saw]).toEqual([false, 'the walk took 2 pictures more'])
    expect(cutVerdict([...walk, message], 'beach').saw).toBe('the walk did not end')
  })

  it('misses a scenery of the walk in sight as the cover goes, and a cover that stays', () => {
    const shown = look(1150, { ...open, tiles: 3, builds: 5, scenery: 'clay_tunnel' })
    expect(cutVerdict([...walk, message, shown], 'beach').saw).toBe(
      'the cover went over clay_tunnel, not beach',
    )
    const coming = look(1150, { ...open, builds: 5, tiles: 2, changing: true })
    expect(cutVerdict([...walk, message, coming], 'beach').ok).toBe(false)
    expect(cutVerdict([...walk, message, ...ends.slice(0, 2)], 'beach').saw).toBe(
      'the cover did not go',
    )
  })

  it('misses a walk that no message met', () => {
    expect(cutVerdict([...walk, look(900, open)], 'beach').ok).toBe(false)
  })
})

describe('a walk that "Stop" ends', () => {
  const press = look(600, { tiles: 4, pressed: true })
  const walk = [look(0, { ...open, pressed: true }), look(100), press]

  it('passes with its pictures and the scenery back', () => {
    const { ok, saw } = stopVerdict([...walk, look(900, { ...open, tiles: 5 })], 'beach')
    expect([ok, saw]).toEqual([true, 'pressed at picture 4: 5 stay, and beach is back'])
  })

  it('misses another scenery, a walk that goes on, and one with no press', () => {
    const wrong = look(900, { ...open, tiles: 5, scenery: 'route_19' })
    expect(stopVerdict([...walk, wrong], 'beach').ok).toBe(false)
    expect(stopVerdict([...walk, look(900, { ...open, tiles: 6 })], 'beach').ok).toBe(false)
    expect(stopVerdict(walk, 'beach').saw).toBe('the walk did not end')
    expect(stopVerdict(walk.slice(0, 2), 'beach').saw).toBe('no press came while the walk ran')
  })
})

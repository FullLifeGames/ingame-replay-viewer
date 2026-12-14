// The lasting forme changes that carry a scene of their own (#203): Primal Reversion, Ultra Burst
// and the Tera formes. Showdown writes the `detailschange` first and the `-primal` or `-burst` line
// right after it, so the change plays at the details and the second line is a state the game
// shows nowhere else. A Tera forme follows its `-terastallize` line.
import { describe, expect, it } from 'vitest'

import { eventsAt, gen7ScriptOf, gen9ScriptOf, NEXT } from '../testing'

const NEAR = { side: 'near', index: 1 } as const
const droppedFrom = (script: ReturnType<typeof gen7ScriptOf>) =>
  script.dropped.filter((drop) => drop.line >= NEXT)

describe('a Primal Reversion', () => {
  it.each([
    ['Groudon', 'Red Orb'],
    ['Kyogre', 'Blue Orb'],
  ])("plays %s's change with the scene primal and drops the -primal line as state", (base, orb) => {
    const script = gen7ScriptOf(
      `|switch|p1a: ${base}|${base}, L50|100/100`,
      `|detailschange|p1a: ${base}|${base}-Primal, L50`,
      `|-primal|p1a: ${base}|${orb}`,
    )

    expect(eventsAt(script, NEXT + 1)).toEqual([
      {
        kind: 'formChange',
        line: NEXT + 1,
        who: NEAR,
        species: `${base}-Primal`,
        lasting: true,
        scene: 'primal',
      },
    ])
    expect(droppedFrom(script)).toEqual([
      expect.objectContaining({ line: NEXT + 2, reason: 'state' }),
    ])
  })

  it('plays the scene of a log that has no -primal line', () => {
    const script = gen7ScriptOf(
      '|switch|p1a: Groudon|Groudon, L50|100/100',
      '|detailschange|p1a: Groudon|Groudon-Primal, L50',
    )

    expect(eventsAt(script, NEXT + 1)).toEqual([expect.objectContaining({ scene: 'primal' })])
    expect(droppedFrom(script)).toEqual([])
  })
})

describe('an Ultra Burst', () => {
  it('plays the change with the scene ultraBurst and drops the -burst line as state', () => {
    const script = gen7ScriptOf(
      '|switch|p1a: Necrozma|Necrozma-Dusk-Mane, L50|100/100',
      '|detailschange|p1a: Necrozma|Necrozma-Ultra, L50',
      '|-burst|p1a: Necrozma|Necrozma-Dusk-Mane|Ultranecrozium Z',
    )

    expect(eventsAt(script, NEXT + 1)).toEqual([
      expect.objectContaining({ species: 'Necrozma-Ultra', lasting: true, scene: 'ultraBurst' }),
    ])
    expect(droppedFrom(script)).toEqual([
      expect.objectContaining({ line: NEXT + 2, reason: 'state' }),
    ])
  })
})

describe('a Tera forme', () => {
  it.each([
    ['Ogerpon', 'Ogerpon-Wellspring-Tera, F, tera:Water', 'Water'],
    ['Ogerpon', 'Ogerpon-Teal-Tera, F, tera:Grass', 'Grass'],
    ['Terapagos', 'Terapagos-Stellar, M, tera:Stellar', 'Stellar'],
  ])(
    'plays the scene tera for the %s forme after its Terastallization (%s)',
    (base, details, type) => {
      const script = gen9ScriptOf(
        `|switch|p1a: ${base}|${base}, F|100/100`,
        `|-terastallize|p1a: ${base}|${type}`,
        `|detailschange|p1a: ${base}|${details}`,
      )

      expect(eventsAt(script, NEXT + 2)).toEqual([
        {
          kind: 'formChange',
          line: NEXT + 2,
          who: NEAR,
          species: details.split(',')[0],
          lasting: true,
          scene: 'tera',
        },
      ])
      expect(droppedFrom(script)).toEqual([])
    },
  )

  it("names Tera Shift as the cause of Terapagos's Terastal forme, with no scene", () => {
    const script = gen9ScriptOf(
      '|switch|p1a: Terapagos|Terapagos, M|100/100',
      '|-activate|p1a: Terapagos|ability: Tera Shift',
      '|detailschange|p1a: Terapagos|Terapagos-Terastal, M',
      '|-heal|p1a: Terapagos|100/100|[silent]',
    )

    expect(eventsAt(script, NEXT + 2)).toEqual([
      {
        kind: 'formChange',
        line: NEXT + 2,
        who: NEAR,
        species: 'Terapagos-Terastal',
        cause: { name: 'Tera Shift', kind: 'ability' },
        lasting: true,
      },
    ])
  })
})

describe('the changes that stay unsupported', () => {
  it('lists a change of no ability and no scene with its reason', () => {
    const text = '|detailschange|p1a: Eternatus|Eternatus-Eternamax'
    const script = gen9ScriptOf('|switch|p1a: Eternatus|Eternatus|100/100', text)

    expect(droppedFrom(script)).toEqual([
      expect.objectContaining({ line: NEXT + 1, text, reason: 'unsupported' }),
    ])
  })
})

describe('a Tera forme in either order', () => {
  // Showdown writes `-terastallize` first. A log in the other order, or with no Terastallization,
  // leaves Ogerpon's Tera forme with no scene and no ability: it stays unsupported, with its row.
  const OGERPON = '|detailschange|p1a: Ogerpon|Ogerpon-Wellspring-Tera, F, tera:Water'

  it('plays the scene when -terastallize comes first', () => {
    const script = gen9ScriptOf(
      '|switch|p1a: Ogerpon|Ogerpon, F|100/100',
      '|-terastallize|p1a: Ogerpon|Water',
      OGERPON,
    )

    expect(eventsAt(script, NEXT + 2)).toEqual([expect.objectContaining({ scene: 'tera' })])
  })

  it('leaves an Ogerpon forme that no Terastallization made unsupported, with no ability', () => {
    const script = gen9ScriptOf('|switch|p1a: Ogerpon|Ogerpon, F|100/100', OGERPON)

    expect(eventsAt(script, NEXT + 1)).toEqual([])
    expect(droppedFrom(script)).toEqual([
      expect.objectContaining({ line: NEXT + 1, reason: 'unsupported' }),
    ])
  })

  it("still gives Terapagos's Terastal forme Tera Shift when no Terastallization made it", () => {
    const script = gen9ScriptOf(
      '|switch|p1a: Terapagos|Terapagos, M|100/100',
      '|detailschange|p1a: Terapagos|Terapagos-Terastal, M',
    )

    expect(eventsAt(script, NEXT + 1)).toEqual([
      expect.objectContaining({ cause: { name: 'Tera Shift', kind: 'ability' } }),
    ])
  })
})

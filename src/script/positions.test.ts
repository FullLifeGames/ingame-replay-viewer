// A double's events name the position of each Pokémon in place (#157): its side's own left or
// right, which Showdown's slot letters `a` and `b` name. A single's events name none.
import { describe, expect, it } from 'vitest'

import { DOUBLES_NEXT, doublesScriptOf, eventsAt, NEXT, scriptOf } from './testing'

const DUGTRIO = { side: 'near', index: 0, position: 'left' } as const
const SKARMORY = { side: 'near', index: 1, position: 'right' } as const
const TYRANITAR = { side: 'far', index: 0, position: 'left' } as const
const ZAPDOS = { side: 'far', index: 1, position: 'right' } as const

/** The events of the last of `lines` in a double. */
function lastOf(...lines: string[]) {
  return eventsAt(doublesScriptOf(...lines), DOUBLES_NEXT + lines.length - 1)
}

describe('the position of a Pokémon in a double', () => {
  it('stands beside its side and team index, the first one sent out on the left', () => {
    const leads = doublesScriptOf().events.filter((event) => event.kind === 'switchIn')

    expect(leads.map(({ who }) => who)).toEqual([DUGTRIO, SKARMORY, TYRANITAR, ZAPDOS])
    expect(leads.filter((lead) => lead.replaces !== undefined)).toEqual([])
  })

  it('comes from the slot the line names, for the Pokémon and for the one of [of]', () => {
    const hurt = '|-damage|p2b: Zapdos|80/100|[from] item: Rocky Helmet|[of] p1b: Skarmory'

    expect(lastOf(hurt)).toMatchObject([{ kind: 'damage', who: ZAPDOS, source: SKARMORY }])
  })

  it('names the ally a move targets', () => {
    const help = '|move|p1b: Skarmory|Helping Hand|p1a: Dugtrio'

    expect(lastOf(help)).toMatchObject([{ kind: 'move', user: SKARMORY, target: DUGTRIO }])
  })

  it('outlives the faint that empties the place', () => {
    expect(lastOf('|faint|p2b: Zapdos')).toMatchObject([{ kind: 'faint', who: ZAPDOS }])
  })

  // Scene: Heal Bell cures Skarmory on the bench, and the line names no slot.
  it('is missing when the line names no slot', () => {
    const out = '|switch|p1b: Blissey|Blissey, F|100/100'
    const [cure] = lastOf(out, '|-curestatus|p1: Skarmory|psn|[silent]')

    expect(cure).toHaveProperty('who', { side: 'near', index: 1 })
  })

  it('is missing in a single', () => {
    const [hit] = eventsAt(scriptOf('|-damage|p2a: Tyranitar|80/100'), NEXT)

    expect(hit).toHaveProperty('who', { side: 'far', index: 0 })
  })
})

describe('a Pokémon in place that the line names without its slot', () => {
  // Scene: Tyranitar has fainted, and Dugtrio's Frisk finds the item of the foe that is left.
  it("takes the client's place as the one foe Frisk can have looked at", () => {
    const frisk = '|-item||Leftovers|[from] ability: Frisk|[of] p1a: Dugtrio'

    expect(lastOf('|faint|p2a: Tyranitar', frisk)).toMatchObject([{ kind: 'item', who: ZAPDOS }])
  })

  // Scene: Skarmory's own Wish comes true while it still stands on the right.
  it("takes the client's place as a wisher", () => {
    const wish = '|-heal|p1b: Skarmory|100/100|[from] move: Wish|[wisher] Skarmory'

    expect(lastOf(wish)).toMatchObject([{ kind: 'heal', who: SKARMORY, wisher: SKARMORY }])
  })
})

describe("the right-hand Pokémon's lines in a double", () => {
  it('name the right-hand one as replaced by a switch', () => {
    const blissey = { side: 'near', index: 2, position: 'right' }

    expect(lastOf('|switch|p1b: Blissey|Blissey, F|100/100')).toMatchObject([
      { kind: 'switchIn', who: blissey, replaces: SKARMORY },
    ])
  })

  it("read the right-hand one's stages when a line sets a stage outright", () => {
    const lines = ['|-boost|p2b: Zapdos|atk|2', '|-setboost|p2b: Zapdos|atk|6']

    expect(lastOf(...lines)).toMatchObject([{ kind: 'statChange', who: ZAPDOS, stages: 4 }])
  })

  it("read the right-hand one's stages when its lowered ones go back", () => {
    const lines = ['|-unboost|p2b: Zapdos|atk|2', '|-clearnegativeboost|p2b: Zapdos']

    expect(lastOf(...lines)).toMatchObject([
      { kind: 'negativeStatReset', who: ZAPDOS, restored: { atk: 2 } },
    ])
  })

  // Scene: Bob's Zoroark stood on the right as Zapdos.
  it("name the right-hand one as the disguise at Illusion's end", () => {
    const zoroark = { side: 'far', index: 2, position: 'right' }

    expect(lastOf('|replace|p2b: Zoroark|Zoroark, M')).toMatchObject([
      { kind: 'replace', who: zoroark, replaces: ZAPDOS },
    ])
  })
})

describe('a Pokémon beside its own disguise', () => {
  // Scene: Bob's Zoroark stands on the left as Zapdos when the real Zapdos comes in on the right.
  // Poison faints the disguise, and Zapdos moves.
  it('keeps its place when the disguise faints', () => {
    const script = doublesScriptOf(
      '|switch|p2b: Blissey|Blissey, F|100/100',
      '|switch|p2a: Zapdos|Zapdos|100/100',
      '|switch|p2b: Zapdos|Zapdos|100/100',
      '|faint|p2a: Zapdos',
      '|move|p2b: Zapdos|Thunderbolt|p1a: Dugtrio',
      '|switch|p2a: Tyranitar|Tyranitar, M|100/100',
    )

    const last = script.events.at(-1)
    expect(last).toMatchObject({ kind: 'switchIn', who: TYRANITAR })
    expect(last).not.toHaveProperty('replaces')
  })
})

describe('the last Pokémon to leave', () => {
  // Scene: Skarmory faints, Dugtrio switches out on the left and comes back on the right.
  it('keeps its team index when it comes back into the other place', () => {
    const script = doublesScriptOf(
      '|faint|p1b: Skarmory',
      '|switch|p1a: Blissey|Blissey, F|100/100',
      '|switch|p1b: Dugtrio|Dugtrio, M|100/100',
    )

    expect(script.teams.near.map(({ name }) => name)).toEqual(['Dugtrio', 'Skarmory', 'Blissey'])
    expect(script.events.at(-1)).toMatchObject({
      kind: 'switchIn',
      who: { side: 'near', index: 0, position: 'right' },
    })
  })

  // Scene: the left place is empty, and Skarmory passes its raised Defense on to Blissey.
  it('still passes its stages on with Baton Pass', () => {
    const lines = [
      '|faint|p1a: Dugtrio',
      '|-boost|p1b: Skarmory|def|2',
      '|switch|p1b: Blissey|Blissey, F|100/100|[from] Baton Pass',
      '|-setboost|p1b: Blissey|def|6',
    ]

    expect(lastOf(...lines)).toMatchObject([{ kind: 'statChange', stat: 'def', stages: 4 }])
  })
})

// A Wish belongs to a position: the log names only the wisher's nickname.
describe('a Wish in a double', () => {
  // Scene: a Zoroark the log never showed stands on the left as Tyranitar and wishes, then Zapdos
  // wishes on the right. Blissey comes in on the left.
  const BLISSEY = '|switch|p2a: Blissey|Blissey, F|50/100'
  const wished = (place: string, name: string) =>
    `|move|p2${place}: ${name}|Wish|p2${place}: ${name}`
  const HEAL = '|-heal|p2a: Blissey|100/100|[from] move: Wish|[wisher] Zoroark'

  it('names the one that used it at the healed position, also after a switch', () => {
    const [heal] = lastOf(wished('a', 'Tyranitar'), wished('b', 'Zapdos'), BLISSEY, HEAL)

    expect(heal).toMatchObject({ kind: 'heal', wisher: { side: 'far', index: 0 } })
  })

  it('is not taken over by a Wish that fails', () => {
    const still = '|move|p2a: Blissey|Wish||[still]'
    const [heal] = lastOf(wished('a', 'Tyranitar'), BLISSEY, still, HEAL)

    expect(heal).toMatchObject({ kind: 'heal', wisher: { side: 'far', index: 0 } })
  })

  it('names none for a position nobody wished at', () => {
    const [heal] = lastOf(wished('b', 'Zapdos'), BLISSEY, HEAL)

    expect(heal).toMatchObject({ kind: 'heal' })
    expect(heal).not.toHaveProperty('wisher')
  })
})

// The rule for a forme change for good (#171): a `|detailschange|` other than a Mega's, which
// Showdown writes with no `[from]`. The ability that makes the change is the one @pkmn/dex names
// for the new forme, or for the battle-only forme it turns back from (Eiscue in snow). A change
// no ability makes stays unsupported with its reason.
import { describe, expect, it } from 'vitest'

import { eventsAt, gen7ScriptOf, gen8ScriptOf, gen9ScriptOf, NEXT } from '../testing'

const NEAR = { side: 'near', index: 1 } as const
const ability = (name: string) => ({ name, kind: 'ability' })

describe('the lasting form change rule', () => {
  it("reads Greninja's change into Ash-Greninja by Battle Bond", () => {
    const script = gen7ScriptOf(
      '|switch|p1a: Greninja|Greninja, M|100/100',
      '|-activate|p1a: Greninja|ability: Battle Bond',
      '|detailschange|p1a: Greninja|Greninja-Ash, M',
    )

    expect(script.dropped.filter((drop) => drop.line >= NEXT)).toEqual([])
    expect(eventsAt(script, NEXT + 2)).toEqual([
      {
        kind: 'formChange',
        line: NEXT + 2,
        who: NEAR,
        species: 'Greninja-Ash',
        cause: ability('Battle Bond'),
        lasting: true,
      },
    ])
  })

  it.each([
    ['Mimikyu', 'Mimikyu-Busted', 'Disguise'],
    ['Eiscue', 'Eiscue-Noice', 'Ice Face'],
  ])('reads %s turning into %s by %s', (base, forme, by) => {
    const script = gen8ScriptOf(
      `|switch|p1a: ${base}|${base}, M|100/100`,
      `|detailschange|p1a: ${base}|${forme}, M`,
    )

    expect(eventsAt(script, NEXT + 1)).toEqual([
      expect.objectContaining({ species: forme, cause: ability(by), lasting: true }),
    ])
  })

  it('names Ice Face for Eiscue turning back from Noice, the forme it leaves', () => {
    const script = gen8ScriptOf(
      '|switch|p1a: Eiscue|Eiscue-Noice, M|100/100',
      '|detailschange|p1a: Eiscue|Eiscue, M',
    )

    expect(eventsAt(script, NEXT + 1)).toEqual([
      expect.objectContaining({ species: 'Eiscue', cause: ability('Ice Face'), lasting: true }),
    ])
  })

  it("reads Palafin-Hero's change by Zero to Hero before its switch-out", () => {
    const script = gen9ScriptOf(
      '|switch|p1a: Palafin|Palafin, M|100/100',
      '|detailschange|p1a: Palafin|Palafin-Hero, M',
      '|switch|p1a: Dugtrio|Dugtrio, M|100/100',
    )

    expect(eventsAt(script, NEXT + 1)).toEqual([
      {
        kind: 'formChange',
        line: NEXT + 1,
        who: NEAR,
        species: 'Palafin-Hero',
        cause: ability('Zero to Hero'),
        lasting: true,
      },
    ])
  })

  it('keeps a change no ability and no scene makes unsupported with its reason', () => {
    const text = '|detailschange|p1a: Eternatus|Eternatus-Eternamax'
    const script = gen8ScriptOf('|switch|p1a: Eternatus|Eternatus|100/100', text)

    expect(script.dropped.filter((drop) => drop.line >= NEXT)).toEqual([
      {
        line: NEXT + 1,
        text,
        reason: 'unsupported',
        detail: 'a forme change for good that no ability makes, which the viewer does not show yet',
      },
    ])
  })
})
